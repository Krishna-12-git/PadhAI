import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { readBoundedJson } from "@/lib/backend/request-body";
import {
  evaluateBinarySearchAttempt,
  GeminiNotConfiguredError,
  GeminiUpstreamError,
} from "@/lib/backend/gemini";
import {
  checkRateLimit,
  isCurrentLegacySession,
  commitSessionTurn,
  extractClientKey,
  getOrCreateServerSession,
  markSessionSolutionRevealed,
  MAX_SESSION_HINTS,
  MAX_SESSION_TURNS,
  resetServerSession,
  runPreEvaluationGuards,
  type ServerSessionState,
} from "@/lib/backend/limits";
import { jsonError, jsonOk } from "@/lib/backend/response";
import { TutorRequestSchema } from "@/lib/backend/schemas";
import type { TutorResponse } from "@/types/api";

const LEGACY_BODY_LIMIT = 64 * 1024;
const pending = new WeakSet<ServerSessionState>();
let concurrent = 0;

export const dynamic = "force-dynamic";

function withSessionHeaders(
  response: ReturnType<typeof jsonOk<TutorResponse>>,
  session: ServerSessionState,
  isFallback = false
) {
  response.headers.set(
    "X-MindBridge-Turns",
    `${session.learnerTurns}/${MAX_SESSION_TURNS}`
  );
  response.headers.set(
    "X-MindBridge-Hints",
    `${session.hintsUsed}/${MAX_SESSION_HINTS}`
  );
  response.headers.set(
    "X-MindBridge-Clarification-Used",
    String(session.clarificationUsed)
  );
  response.headers.set("X-MindBridge-Completed", String(session.runCompleted));
  response.headers.set("X-MindBridge-Fallback", String(isFallback));
  return response;
}

export async function POST(request: Request) {
  if (!localTutorEnabled()) return jsonError("The remote tutor is unavailable in this release.", 403);
  let rawBody: unknown;
  try {
    const body = await readBoundedJson(request, LEGACY_BODY_LIMIT);
    if (!body) return jsonError("Request body exceeds 64 KiB.", 413);
    rawBody = body.data;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsedRequest = TutorRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    const firstIssue = parsedRequest.error.issues[0];
    return jsonError(firstIssue?.message ?? "Invalid request payload.", 400);
  }

  const { action = "submit", message, session_id, history } =
    parsedRequest.data;

  const clientKey = extractClientKey(request, session_id);
  const rateLimit = checkRateLimit(clientKey);
  if (!rateLimit.allowed) {
    const res = jsonError(
      "Rate limit exceeded. Please wait before submitting another attempt.",
      429
    );
    res.headers.set("Retry-After", String(rateLimit.retryAfterSeconds));
    return res;
  }

  if (action === "reset") {
    resetServerSession(session_id);
    return jsonOk({ ok: true, reset: true }, 200);
  }

  const { session, ephemeral, evicted } = getOrCreateServerSession(session_id);

  if (evicted) {
    return jsonError(
      "This run session expired or is no longer active on the server. Start a new run to continue.",
      409
    );
  }

  if (pending.has(session)) return jsonError("A tutor request is already in progress.", 409);

  // Rule 10: No submissions after Turn 3 or run completion.
  if (session.runCompleted || session.learnerTurns >= MAX_SESSION_TURNS) {
    return jsonError(
      "This run has already completed. Start a new run to practice again.",
      409
    );
  }

  // Rule 8: Show Solution immediately reveals reference answer, counts as current learner turn, and ends run.
  if (action === "reveal_solution") {
    const revealed = markSessionSolutionRevealed(session, ephemeral);
    return withSessionHeaders(jsonOk(revealed, 200), session, false);
  }

  const preGuardResponse = runPreEvaluationGuards(message, session);
  if (preGuardResponse) {
    commitSessionTurn(
      session,
      ephemeral,
      message?.trim() ?? "",
      preGuardResponse
    );
    return withSessionHeaders(jsonOk(preGuardResponse, 200), session, false);
  }

  if (concurrent >= 8) return jsonError("Legacy tutor is busy. Please retry shortly.", 503);
  const currentTurn = session.learnerTurns + 1;
  const effectiveHistory =
    session.history.length > 0 ? session.history : (history ?? []);

  pending.add(session);
  concurrent++;
  try {
    const { evaluation, isFallback } = await evaluateBinarySearchAttempt({
      message: message!.trim(),
      currentTurn,
      priorHintsUsed: session.hintsUsed,
      clarificationUsed: session.clarificationUsed,
      history: effectiveHistory,
      signal: request.signal,
    });

    if (request.signal.aborted) return jsonError("Tutor request was cancelled.", 408);
    if (!ephemeral && !isCurrentLegacySession(session)) return jsonError("The learning session changed. Try again.", 409);
    commitSessionTurn(session, ephemeral, message!.trim(), evaluation);
    return withSessionHeaders(jsonOk(evaluation, 200), session, isFallback);
  } catch (error) {
    if (request.signal.aborted) return jsonError("Tutor request was cancelled.", 408);
    if (error instanceof GeminiNotConfiguredError) {
      return jsonError(
        "Tutor service is not configured. Set a valid GEMINI_API_KEY in .env.",
        503
      );
    }

    if (error instanceof GeminiUpstreamError) {
      return jsonError(error.message, error.httpStatus);
    }

    return jsonError("Unexpected server error while evaluating reasoning.", 500);
  } finally {
    pending.delete(session);
    concurrent--;
  }
}

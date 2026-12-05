import {
  evaluateBinarySearchAttempt,
  GeminiNotConfiguredError,
  GeminiUpstreamError,
} from "@/lib/backend/gemini";
import {
  checkRateLimit,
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
  let rawBody: unknown;
  try {
    rawBody = await request.json();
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

  if (action === "reset") {
    resetServerSession(session_id);
    return jsonOk({ ok: true, reset: true }, 200);
  }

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

  const { session, ephemeral, evicted } = getOrCreateServerSession(session_id);

  if (evicted) {
    return jsonError(
      "This run session expired or is no longer active on the server. Start a new run to continue.",
      409
    );
  }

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

  const currentTurn = session.learnerTurns + 1;
  const effectiveHistory =
    session.history.length > 0 ? session.history : (history ?? []);

  try {
    const { evaluation, isFallback } = await evaluateBinarySearchAttempt({
      message: message!.trim(),
      currentTurn,
      priorHintsUsed: session.hintsUsed,
      clarificationUsed: session.clarificationUsed,
      history: effectiveHistory,
    });

    commitSessionTurn(session, ephemeral, message!.trim(), evaluation);
    return withSessionHeaders(jsonOk(evaluation, 200), session, isFallback);
  } catch (error) {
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
  }
}

import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { betaConfig, betaCookie, betaIdentity, betaRegion, betaSessionSeconds, redeemBetaInvite, redeemPublicBeta, type BetaConfig } from "@/lib/backend/hosted-beta/access";
import { COMPLETION_LIMIT, GEMMA_CONTEXT_LIMIT, pilotNeurons, runHostedTutor } from "@/lib/backend/hosted-pilot/provider";
import { readBoundedJson } from "@/lib/backend/request-body";
import { jsonError, jsonOk } from "@/lib/backend/response";
import { MAX_QUESTION, asksCompleteAnswer } from "@/lib/local-tutor/contract";

export const maxDuration = 40;

const inputSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("invite"), code: z.string().max(128), consent: z.literal(true) }),
  z.strictObject({ action: z.literal("join"), challenge: z.string().min(1).max(2048), consent: z.literal(true) }),
  z.strictObject({
    action: z.literal("chat"),
    mode: z.enum(["discussion", "solution"]),
    question: z.string().trim().min(1).max(MAX_QUESTION),
    history: z.array(z.strictObject({ role: z.enum(["user", "assistant"]), content: z.string().max(MAX_QUESTION) })).max(8),
  }),
]);

function quota(config: BetaConfig, message: Record<string, string | number>) {
  return fetch(config.quotaUrl, {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3500),
    headers: { Authorization: `Bearer ${config.quotaSecret}`, "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });
}

export async function POST(request: NextRequest) {
  const config = betaConfig(request.headers);
  if (!config || !betaRegion(request.headers, config) || request.headers.get("origin") !== `https://${request.headers.get("host")}`) {
    return jsonError("Hosted beta unavailable.", 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return jsonError("Expected JSON.", 415);
  let data: unknown;
  try {
    const parsed = await readBoundedJson(request, 14_000);
    if (!parsed) return jsonError("The message and its context are too long.", 413);
    data = parsed.data;
  } catch {
    return jsonError("Invalid JSON.", 400);
  }
  const parsed = inputSchema.safeParse(data);
  if (!parsed.success) return jsonError("Invalid beta request.", 400);
  const input = parsed.data;
  if (input.action === "invite" || input.action === "join") {
    let cookie;
    try {
      cookie = input.action === "invite" ? redeemBetaInvite(input.code, config)
        : await redeemPublicBeta(input.challenge, request.headers, config);
    } catch { return jsonError("Beta access is temporarily unavailable.", 503); }
    if (!cookie) return jsonError("Beta access could not be verified.", 403);
    const response = jsonOk({ ok: true });
    response.cookies.set(betaCookie, cookie, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: betaSessionSeconds });
    return response;
  }
  const uid = betaIdentity(request.cookies.get(betaCookie)?.value, config, Date.now(), request.headers);
  if (!uid) return jsonError("A valid beta invite is required.", 403);
  if (input.mode === "discussion" && asksCompleteAnswer(input.question)) {
    return jsonError("Use Get Solution for a worked answer, or ask for a hint.", 400);
  }
  const id = randomUUID();
  const day = new Date().toISOString().slice(0, 10);
  const reserve = pilotNeurons("gemma", GEMMA_CONTEXT_LIMIT, COMPLETION_LIMIT);
  const startedAt = performance.now();
  let stage: "reserve" | "provider" | "settle" = "reserve";
  const logFailure = (failureStage: typeof stage | "validation", reason: string) => {
    console.warn("Hosted beta request failed", {
      stage: failureStage, reason, elapsedMs: Math.round(performance.now() - startedAt),
    });
  };
  try {
    if (request.signal.aborted) return jsonError("This request was cancelled.", 408);
    const permit = await quota(config, { action: "reserve", id, uid, day, reserve });
    if (permit.status === 429) return jsonError("The beta is busy or has reached its usage limit. Please try later.", 429);
    if (permit.status !== 204 || request.signal.aborted || new Date().toISOString().slice(0, 10) !== day) return jsonError("The beta is temporarily unavailable.", 503);
    stage = "provider";
    const model = await runHostedTutor(input.question, input.mode, input.history, config.account, config.token, request.signal);
    stage = "settle";
    if ("inputTokens" in model && model.inputTokens != null && model.outputTokens != null) {
      if (model.inputTokens > GEMMA_CONTEXT_LIMIT || model.outputTokens > COMPLETION_LIMIT ||
          (model.reasoningTokens != null && model.reasoningTokens > model.outputTokens)) {
        await quota(config, { action: "halt", id, day });
        return jsonError("Hosted tutoring is temporarily paused.", 503);
      }
      await quota(config, { action: "settle", id, day, used: pilotNeurons("gemma", model.inputTokens, model.outputTokens) });
    }
    const diagnostic = "diagnostics" in model ? model.diagnostics : undefined;
    if (diagnostic && "rejection" in diagnostic && diagnostic.rejection === "incomplete_solution") {
      logFailure("validation", "incomplete_solution");
      return jsonError("The tutor did not finish a worked answer. Try Get Solution again later.", 422);
    }
    if ("upstreamStatus" in model || !("reply" in model) || !model.reply) {
      const invalid = "invalidCompletion" in model && model.invalidCompletion;
      logFailure(invalid ? "validation" : "provider", invalid ? "invalid_completion" : "upstream_error");
      return jsonError("The tutor could not reply. Your conversation is still here.", 502);
    }
    return jsonOk(model.reply);
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    const reason = name === "TimeoutError" || name === "AbortError" || name === "TypeError" || name === "SyntaxError"
      ? name : "UnexpectedError";
    logFailure(stage, reason);
    return jsonError("Hosted tutoring is temporarily unavailable. Please try later.", 503);
  }
}

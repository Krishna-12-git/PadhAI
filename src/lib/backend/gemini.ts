import { localTutorEnabled, publicGeminiRegion } from "./deployment-mode";
import { GoogleGenAI, type GenerateContentConfig } from "@google/genai";
import type { HintNumber, TutorHistoryTurn, TutorResponse } from "@/types/api";
import { BINARY_SEARCH_SYSTEM_INSTRUCTION } from "./binary-search-problem";
import { getServerEnv } from "./env";
import { MAX_SESSION_CLARIFICATIONS } from "./limits";
import {
  applyTutorPolicy,
  buildMalformedFallbackResponse,
  parseModelTutorResponse,
  scrubSecrets,
} from "./policy";
import { GEMINI_TUTOR_RESPONSE_SCHEMA } from "./schemas";

export interface GeminiClientStatus {
  configured: boolean;
  model: string;
  phase: "active" | "unconfigured";
}

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super("GEMINI_API_KEY is not configured on the server.");
    this.name = "GeminiNotConfiguredError";
  }
}

export type GeminiErrorKind =
  | "invalid_api_key"
  | "model_unavailable"
  | "rate_limit"
  | "network_error"
  | "provider_failure";

export class GeminiUpstreamError extends Error {
  readonly kind: GeminiErrorKind;
  readonly httpStatus: number;

  constructor(kind: GeminiErrorKind, message: string, httpStatus: number) {
    super(message);
    this.name = "GeminiUpstreamError";
    this.kind = kind;
    this.httpStatus = httpStatus;
  }
}

const TRANSIENT_RETRY_DELAY_MS = 400;

let cachedAiClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getGeminiClient(apiKey: string): GoogleGenAI {
  if (!cachedAiClient || cachedAiClient.apiKey !== apiKey) {
    cachedAiClient = { apiKey, client: new GoogleGenAI({ apiKey }) };
  }
  return cachedAiClient.client;
}

function classifyGeminiError(
  error: unknown,
  secretApiKey: string
): GeminiUpstreamError {
  const rawMessage =
    error instanceof Error ? error.message : String(error ?? "Unknown error");
  const safeMessage = scrubSecrets(rawMessage, secretApiKey);
  const lower = safeMessage.toLowerCase();

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return new GeminiUpstreamError(
      "invalid_api_key",
      "Fallback notice: Gemini API authentication failed. Verify server GEMINI_API_KEY configuration. No turn was consumed.",
      502
    );
  }

  if (
    lower.includes("not_found") ||
    lower.includes("404") ||
    (lower.includes("model") && lower.includes("not found"))
  ) {
    return new GeminiUpstreamError(
      "model_unavailable",
      "Fallback notice: Configured Gemini model is unavailable. Verify server GEMINI_MODEL. No turn was consumed.",
      502
    );
  }

  if (
    lower.includes("resource_exhausted") ||
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return new GeminiUpstreamError(
      "rate_limit",
      "Fallback notice: Gemini provider rate limit or quota reached. No turn was consumed — please wait a moment and retry.",
      429
    );
  }

  const errorName = error instanceof Error ? error.name.toLowerCase() : "";
  const isAbortLike =
    errorName === "aborterror" ||
    errorName === "timeouterror" ||
    lower.includes("econnreset") ||
    lower.includes("etimedout") ||
    lower.includes("enotfound") ||
    lower.includes("fetch failed") ||
    lower.includes("network") ||
    lower.includes("timeout") ||
    lower.includes("aborted");

  if (isAbortLike) {
    return new GeminiUpstreamError(
      "network_error",
      "Fallback notice: Network timeout or connection error reaching Gemini API. No turn was consumed — please retry.",
      502
    );
  }

  return new GeminiUpstreamError(
    "provider_failure",
    "Fallback notice: Gemini AI provider is temporarily unavailable. No turn was consumed — please retry.",
    502
  );
}

export interface EvaluationResult {
  evaluation: TutorResponse;
  isFallback: boolean;
}

export function getGeminiStatus(): GeminiClientStatus {
  const { isGeminiConfigured, geminiModel } = getServerEnv();

  return {
    configured: isGeminiConfigured,
    model: geminiModel,
    phase: isGeminiConfigured ? "active" : "unconfigured",
  };
}

function buildEvaluationPrompt(params: {
  message: string;
  currentTurn: number;
  priorHintsUsed: HintNumber;
  clarificationUsed: boolean;
  history: TutorHistoryTurn[];
}): string {
  const recentHistory = params.history.slice(-6);
  const formattedHistory =
    recentHistory.length > 0
      ? recentHistory
          .map(
            (turn, index) =>
              `<turn index="${index + 1}" role="${turn.role}">${turn.content}</turn>`
          )
          .join("\n")
      : "None";

  const clarificationsRemaining = params.clarificationUsed
    ? 0
    : MAX_SESSION_CLARIFICATIONS;

  const safeStudentMessage =
    params.message.trim().length > 0 ? params.message : "(empty submission)";

  return [
    "Evaluate the student's reasoning strictly against the Binary Search source of truth.",
    `Application-enforced current_turn: ${params.currentTurn} of 3`,
    `Application-enforced prior_hints_given: ${params.priorHintsUsed} of 2`,
    `Application-enforced clarifications_remaining: ${clarificationsRemaining}`,
    "",
    "<conversation_history>",
    formattedHistory,
    "</conversation_history>",
    "",
    "<student_message>",
    safeStudentMessage,
    "</student_message>",
  ].join("\n");
}

/**
 * Evaluates a student's Binary Search reasoning using the official @google/genai SDK.
 * All AI calls execute strictly on the server and pass through schema + policy checks.
 */
export async function evaluateBinarySearchAttempt(params: {
  message: string;
  currentTurn: number;
  priorHintsUsed: HintNumber;
  clarificationUsed: boolean;
  history?: TutorHistoryTurn[];
  signal?: AbortSignal;
}): Promise<EvaluationResult> {
  const { rawText, geminiApiKey } = await generateTutorContent(
    buildEvaluationPrompt({ ...params, history: params.history ?? [] }),
    {
      systemInstruction: BINARY_SEARCH_SYSTEM_INSTRUCTION,
      responseSchema: GEMINI_TUTOR_RESPONSE_SCHEMA,
      maxOutputTokens: 1024,
    }, params.signal
  );
  const parsed = parseModelTutorResponse(rawText);
  if (!parsed) {
    return {
      evaluation: buildMalformedFallbackResponse(
        params.currentTurn,
        params.priorHintsUsed,
        params.clarificationUsed
      ),
      isFallback: true,
    };
  }

  return {
    evaluation: applyTutorPolicy(parsed, {
      currentTurn: params.currentTurn,
      priorHintsUsed: params.priorHintsUsed,
      clarificationUsed: params.clarificationUsed,
      secretApiKey: geminiApiKey,
      studentMessage: params.message,
    }),
    isFallback: false,
  };
}

export async function generateTutorContent(
  prompt: string,
  config: Pick<GenerateContentConfig,
    "systemInstruction" | "responseSchema" | "responseJsonSchema" | "maxOutputTokens" | "responseMimeType">,
  signal?: AbortSignal,
  publicHeaders?: Headers
) {
  const {
    geminiApiKey,
    geminiModel,
    geminiTimeoutMs,
    isGeminiConfigured,
  } = getServerEnv();

  const publicRequest = !!publicHeaders && publicGeminiRegion(publicHeaders);
  if ((!localTutorEnabled() && !publicRequest) || !isGeminiConfigured) {
    throw new GeminiNotConfiguredError();
  }

  const ai = getGeminiClient(geminiApiKey);
  let rawText: string | undefined;
  let finishReason: string | undefined;
  let lastClassifiedError: GeminiUpstreamError | undefined;
  const evaluationStartedAt = Date.now();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(geminiTimeoutMs);
      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          ...config,
          temperature: 0.35,
          abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        },
      });
      rawText = response.text;
      finishReason = response.candidates?.[0]?.finishReason;
      lastClassifiedError = undefined;
      break;
    } catch (error) {
      signal?.throwIfAborted();
      lastClassifiedError = classifyGeminiError(error, geminiApiKey);
      const elapsedMs = Date.now() - evaluationStartedAt;
      const isRetryable =
        lastClassifiedError.kind === "network_error" ||
        lastClassifiedError.kind === "provider_failure";
      if (publicRequest || !isRetryable || attempt > 0 || elapsedMs >= geminiTimeoutMs * 0.75) {
        break;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, TRANSIENT_RETRY_DELAY_MS)
      );
    }
  }

  if (lastClassifiedError !== undefined) {
    throw lastClassifiedError;
  }

  return { rawText, finishReason, geminiApiKey };
}

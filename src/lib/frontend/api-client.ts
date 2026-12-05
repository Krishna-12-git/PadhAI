import { API_ROUTES } from "@/lib/shared/constants";
import type {
  ApiErrorResponse,
  HealthCheckResponse,
  HintNumber,
  TutorRequestPayload,
  TutorResponse,
  TutorStatus,
} from "@/types/api";

export interface TutorSubmissionResult {
  evaluation: TutorResponse;
  serverTurnsUsed?: number;
  serverHintsUsed?: HintNumber;
  serverClarificationUsed?: boolean;
  serverCompleted?: boolean;
  isFallback: boolean;
}

const VALID_TUTOR_STATUSES: ReadonlySet<string> = new Set<TutorStatus>([
  "correct",
  "incorrect",
  "partial",
  "off_topic",
  "needs_clarification",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isApiErrorPayload(value: unknown): value is ApiErrorResponse {
  return (
    isRecord(value) &&
    value.ok === false &&
    typeof value.error === "string" &&
    value.error.trim().length > 0
  );
}

function isTutorResponsePayload(value: unknown): value is TutorResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value.status === "string" &&
    VALID_TUTOR_STATUSES.has(value.status) &&
    typeof value.feedback === "string" &&
    value.feedback.trim().length > 0 &&
    (value.misconception === null || typeof value.misconception === "string") &&
    (value.hint === null || typeof value.hint === "string") &&
    (value.hint_number === 0 || value.hint_number === 1 || value.hint_number === 2) &&
    typeof value.should_reveal_solution === "boolean"
  );
}

function isHealthCheckPayload(value: unknown): value is HealthCheckResponse {
  if (!isRecord(value) || !isRecord(value.gemini)) return false;
  return (
    typeof value.ok === "boolean" &&
    (value.status === "ok" || value.status === "degraded") &&
    typeof value.service === "string" &&
    typeof value.timestamp === "string" &&
    typeof value.gemini.configured === "boolean" &&
    typeof value.gemini.model === "string" &&
    (value.gemini.phase === "active" || value.gemini.phase === "unconfigured")
  );
}

function parseNumerator(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const part = headerValue.split("/")[0];
  const parsed = Number(part);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseHeaderBoolean(headerValue: string | null): boolean | undefined {
  if (headerValue === "true") return true;
  if (headerValue === "false") return false;
  return undefined;
}

export async function fetchHealthStatus(
  signal?: AbortSignal
): Promise<HealthCheckResponse> {
  const response = await fetch(API_ROUTES.health, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid JSON returned by health check endpoint.");
  }

  if (!isHealthCheckPayload(data)) {
    throw new Error("Invalid health check response format.");
  }

  return data;
}

export async function submitTutorAttempt(
  payload: TutorRequestPayload
): Promise<TutorSubmissionResult> {
  const response = await fetch(API_ROUTES.tutor, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorMessage = isApiErrorPayload(data)
      ? data.error
      : `Request failed with status ${response.status}`;
    throw new Error(errorMessage);
  }

  if (!isTutorResponsePayload(data)) {
    throw new Error("Invalid tutor evaluation payload returned by server.");
  }

  const serverTurnsUsed = parseNumerator(
    response.headers.get("X-MindBridge-Turns")
  );
  const rawHints = parseNumerator(response.headers.get("X-MindBridge-Hints"));
  const serverHintsUsed: HintNumber | undefined =
    rawHints === 0 || rawHints === 1 || rawHints === 2 ? rawHints : undefined;

  return {
    evaluation: data,
    serverTurnsUsed,
    serverHintsUsed,
    serverClarificationUsed: parseHeaderBoolean(
      response.headers.get("X-MindBridge-Clarification-Used")
    ),
    serverCompleted: parseHeaderBoolean(
      response.headers.get("X-MindBridge-Completed")
    ),
    isFallback: response.headers.get("X-MindBridge-Fallback") === "true",
  };
}

export async function resetTutorSession(sessionId: string): Promise<void> {
  try {
    await fetch(API_ROUTES.tutor, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        action: "reset",
        session_id: sessionId,
      } satisfies TutorRequestPayload),
    });
  } catch {
    // Non-blocking cleanup; client already rotates to a fresh session_id.
  }
}

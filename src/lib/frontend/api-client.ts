import { API_ROUTES } from "@/lib/shared/constants";
import type {
  ApiErrorResponse,
  HealthCheckResponse,
  HintNumber,
  TutorRequestPayload,
  TutorResponse,
} from "@/types/api";

export interface TutorSubmissionResult {
  evaluation: TutorResponse;
  serverTurnsUsed?: number;
  serverHintsUsed?: HintNumber;
  serverClarificationUsed?: boolean;
  serverCompleted?: boolean;
  isFallback: boolean;
}

function parseNumerator(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const part = headerValue.split("/")[0];
  const parsed = Number(part);
  return Number.isFinite(parsed) ? parsed : undefined;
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

  return (await response.json()) as HealthCheckResponse;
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

  let data: TutorResponse | ApiErrorResponse | null = null;
  try {
    data = (await response.json()) as TutorResponse | ApiErrorResponse;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorMessage =
      data && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new Error(errorMessage);
  }

  if (!data) {
    throw new Error("Empty response from tutor service.");
  }

  const serverTurnsUsed = parseNumerator(
    response.headers.get("X-MindBridge-Turns")
  );
  const rawHints = parseNumerator(response.headers.get("X-MindBridge-Hints"));
  const serverHintsUsed =
    rawHints === 0 || rawHints === 1 || rawHints === 2 ? rawHints : undefined;
  const clarificationHeader = response.headers.get(
    "X-MindBridge-Clarification-Used"
  );
  const serverClarificationUsed =
    clarificationHeader === "true"
      ? true
      : clarificationHeader === "false"
        ? false
        : undefined;
  const completedHeader = response.headers.get("X-MindBridge-Completed");
  const serverCompleted =
    completedHeader === "true"
      ? true
      : completedHeader === "false"
        ? false
        : undefined;
  const isFallback = response.headers.get("X-MindBridge-Fallback") === "true";

  return {
    evaluation: data as TutorResponse,
    serverTurnsUsed,
    serverHintsUsed,
    serverClarificationUsed,
    serverCompleted,
    isFallback,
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

export type TutorStatus =
  | "correct"
  | "incorrect"
  | "partial"
  | "off_topic"
  | "needs_clarification";

export type HintNumber = 0 | 1 | 2;

export type TutorAction = "submit" | "reveal_solution" | "reset";

export interface TutorHistoryTurn {
  role: "student" | "tutor";
  content: string;
}

export interface TutorRequestPayload {
  action?: TutorAction;
  message?: string;
  session_id?: string;
  history?: TutorHistoryTurn[];
}

export interface TutorResponse {
  status: TutorStatus;
  feedback: string;
  misconception: string | null;
  hint: string | null;
  hint_number: HintNumber;
  should_reveal_solution: boolean;
}

export interface HealthCheckResponse {
  ok: boolean;
  status: "ok" | "degraded";
  service: string;
  timestamp: string;
  gemini: {
    configured: boolean;
    model: string;
    phase: "active" | "unconfigured";
  };
}

export interface ApiErrorResponse {
  ok: false;
  error: string;
}

export type { CodingTutorRequest, CodingTutorResponse } from "@/lib/backend/coding-tutor-contract";

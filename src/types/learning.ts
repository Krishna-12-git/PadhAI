import type { TutorResponse, TutorStatus } from "@/types/api";

export type LearningModeId = "explain" | "practice" | "summarize";

export interface LearningFeature {
  id: string;
  title: string;
  description: string;
  badge: string;
  href?: string;
}

export interface LearningModeOption {
  id: LearningModeId;
  label: string;
  summary: string;
}

export type UnderstandingLabel =
  | "Demonstrated Understanding"
  | "Developing"
  | "Getting Started";

export interface ChatTurnMessage {
  id: string;
  role: "student" | "tutor";
  content: string;
  turnNumber: number;
  evaluation?: TutorResponse;
  isFallback?: boolean;
}

export interface RunSummaryData {
  label: UnderstandingLabel;
  understood: string;
  gap: string;
  recommendation: string;
  finalStatus: TutorStatus | "solution_revealed";
}

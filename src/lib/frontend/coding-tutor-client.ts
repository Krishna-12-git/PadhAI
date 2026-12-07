import { memoryEvent as memoryEventSchema } from "@/lib/learning-memory/contract";
import {
  DiscussionOutputSchema,
  SolutionOutputSchema,
  type CodingTutorRequest,
} from "@/lib/backend/coding-tutor-contract";
import { assessmentViewSchema } from "@/lib/assessment/contract";
import type { EducationalWalkthrough } from "@/lib/visualizations/walkthrough";
import type { Visualization } from "@/lib/visualizations/schema";
import { API_ROUTES } from "@/lib/shared/constants";

export interface TutorContextMetadata {
  active: boolean;
  preset: boolean;
  topic?: string;
  switched: boolean;
  language?: "Hindi-Devanagari" | "Hindi-Latin" | "Hinglish-Latin" | "English-Latin";
}

export class CodingTutorError extends Error {
  constructor(
    message: string,
    readonly unavailable = false,
    readonly retryAt = 0
  ) {
    super(message);
    this.name = "CodingTutorError";
  }
}

export async function requestCodingTutor(payload: CodingTutorRequest, signal: AbortSignal) {
  const response = await fetch(API_ROUTES.codingTutor, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error : `Tutor request failed (HTTP ${response.status}). Please try again.`;
    const delay = Number(response.headers.get("Retry-After"));
    const retryAt = response.status === 429 && Number.isFinite(delay) && delay > 0
      ? Date.now() + Math.min(delay, 300) * 1000 : 0;
    throw new CodingTutorError(message, response.headers.get("X-PadhAI-Session-Unavailable") === "true", retryAt);
  }

  if (data && typeof data === "object") {
    if (payload.action === "reset" && "ok" in data && data.ok === true && "reset" in data && data.reset === true) {
      return { mode: "reset" as const };
    }
    if ("mode" in data) {
      const { mode, visualization: optional, walkthrough: optionalWalkthrough, assessment: optionalAssessment, memoryEvent: optionalMemory, ...content } = data as Record<string, unknown>;
      // The lazy visualization component validates again before any rendering.
      const visualization = optional && typeof optional === "object" && "plan" in optional &&
        "playback" in optional && optional.playback === (mode === "discussion" ? "guided" : "worked")
        ? optional as Visualization : undefined;
      const walkthrough = optionalWalkthrough && typeof optionalWalkthrough === "object" && "playback" in optionalWalkthrough
        && optionalWalkthrough.playback === (mode === "discussion" ? "guided" : "worked")
        ? optionalWalkthrough as EducationalWalkthrough : undefined;
      const memoryEvent = "remember" in payload && payload.remember ? memoryEventSchema.safeParse(optionalMemory).data : undefined;
      const assessment = assessmentViewSchema.safeParse(optionalAssessment);
      if (mode === "assessment" && payload.action?.startsWith("assess_") &&
        (optionalAssessment === null || assessment.success)) {
        return { mode: "assessment" as const, assessment: assessment.data ?? null, ...(memoryEvent ? { memoryEvent } : {}) };
      }
      if (payload.action === "get_solution" && mode === "solution") {
        const parsed = SolutionOutputSchema.safeParse(content);
        if (parsed.success) return { mode: "solution" as const, ...parsed.data, ...(visualization ? { visualization } : {}), ...(walkthrough ? { walkthrough } : {}) };
      }
      if ((!payload.action || payload.action === "discuss") && mode === "discussion") {
        const parsed = DiscussionOutputSchema.safeParse(content);
        const active = response.headers.get("X-PadhAI-Active-Problem");
        if (parsed.success && (active === "true" || active === "false")) {
          const topic = response.headers.get("X-PadhAI-Topic");
          const language = response.headers.get("X-PadhAI-Reply-Language");
          try {
            const context: TutorContextMetadata = {
              active: active === "true",
              preset: response.headers.get("X-PadhAI-Preset") === "binary-search-31",
              switched: response.headers.get("X-PadhAI-Topic-Switched") === "true",
              ...(language === "Hindi-Devanagari" || language === "Hindi-Latin" || language === "Hinglish-Latin" || language === "English-Latin" ? { language } : {}),
              topic: topic ? decodeURIComponent(topic) : undefined,
            };
            return { mode: "discussion" as const, ...parsed.data, context, ...(memoryEvent ? { memoryEvent } : {}), ...(assessment.success ? { assessment: assessment.data } : {}), ...(visualization ? { visualization } : {}), ...(walkthrough ? { walkthrough } : {}) };
          } catch {
            throw new CodingTutorError("The tutor returned invalid topic information. Please try again.");
          }
        }
      }
    }
  }
  throw new CodingTutorError("The tutor returned an invalid reply. Please try again.");
}

import type { HintNumber, TutorResponse } from "@/types/api";
import { DETERMINISTIC_HINTS } from "./binary-search-problem";
import { MAX_SESSION_TURNS } from "./limits";
import { TutorResponseSchema } from "./schemas";

const SPOILER_PATTERNS: RegExp[] = [
  /\bmid\s*=\s*5\b/i,
  /\bindex\s*(?:is\s*)?5\b/i,
  /\bfound\s+at\s+(?:index\s*)?5\b/i,
  /\barray\[5\]\s*=\s*31\b/i,
];

function stripCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("```")) {
    return trimmed;
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export function scrubSecrets(value: string, secretApiKey: string): string {
  if (!secretApiKey || secretApiKey.length < 6) {
    return value;
  }
  return value.split(secretApiKey).join("[REDACTED]");
}

function containsSolutionSpoiler(text: string): boolean {
  return SPOILER_PATTERNS.some((pattern) => pattern.test(text));
}

export function buildMalformedFallbackResponse(
  currentTurn = 1,
  priorHintsUsed: HintNumber = 0,
  clarificationUsed = false
): TutorResponse {
  if (currentTurn >= MAX_SESSION_TURNS) {
    return {
      status: "incorrect",
      feedback:
        "[Fallback Evaluation] The AI provider returned an unreadable response on your final turn, so here is the complete worked solution.",
      misconception: null,
      hint: DETERMINISTIC_HINTS.solution,
      hint_number: 0,
      should_reveal_solution: true,
    };
  }

  if (clarificationUsed) {
    const nextHint: 1 | 2 = priorHintsUsed === 0 ? 1 : 2;
    return {
      status: "incorrect",
      feedback:
        "[Fallback Evaluation] The AI provider returned an unreadable response. Use the hint below to continue your Binary Search trace.",
      misconception: null,
      hint: DETERMINISTIC_HINTS[nextHint],
      hint_number: nextHint,
      should_reveal_solution: false,
    };
  }

  return {
    status: "needs_clarification",
    feedback:
      "[Fallback Evaluation] The AI provider returned an unreadable response. Could you restate your Binary Search steps (low, high, mid, and inspected value) for target 31?",
    misconception: null,
    hint: null,
    hint_number: 0,
    should_reveal_solution: false,
  };
}

/**
 * Parses and schema-validates raw model text into a strict TutorResponse.
 * Returns null if the model output is malformed JSON or violates the schema.
 */
export function parseModelTutorResponse(
  rawText: string | undefined
): TutorResponse | null {
  if (!rawText || rawText.trim().length === 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFences(rawText));
  } catch {
    return null;
  }

  const validated = TutorResponseSchema.safeParse(parsed);
  if (!validated.success) {
    return null;
  }

  return validated.data;
}

export interface PolicyContext {
  currentTurn: number;
  priorHintsUsed: HintNumber;
  clarificationUsed: boolean;
  secretApiKey: string;
  studentMessage: string;
}

/**
 * Enforces deterministic application-level tutoring rules:
 * - Rule 1-3: Max 3 learner turns, max 2 hints, max 1 neutral clarification
 * - Rule 4: Clarification is not a hint
 * - Rule 5: If clarification was used, only Hint 1 can be issued before Turn 3 reveals solution
 * - Rule 6: Partial answers count as incorrect for progression
 * - Rule 7: Off-topic/injection messages redirect without counting as hints
 * - Rule 9: Unsuccessful 3rd turn reveals the worked solution without inflating hintsUsed
 * - Rule 11: Correct answer completes session with no hints/solution reveal
 */
export function applyTutorPolicy(
  aiResponse: TutorResponse,
  context: PolicyContext
): TutorResponse {
  const {
    currentTurn,
    priorHintsUsed,
    clarificationUsed,
    secretApiKey,
    studentMessage,
  } = context;

  const feedback = scrubSecrets(aiResponse.feedback.trim(), secretApiKey);
  const misconception = aiResponse.misconception
    ? scrubSecrets(aiResponse.misconception.trim(), secretApiKey)
    : null;

  if (aiResponse.status === "correct") {
    return {
      status: "correct",
      feedback,
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    };
  }

  // Rule 9: Unsuccessful third turn automatically reveals the complete solution.
  // Keep hint_number=0 so hintsUsed never exceeds the hints actually issued on turns 1-2.
  if (currentTurn >= MAX_SESSION_TURNS) {
    return {
      status: aiResponse.status,
      feedback,
      misconception: aiResponse.status === "off_topic" ? null : misconception,
      hint: DETERMINISTIC_HINTS.solution,
      hint_number: 0,
      should_reveal_solution: true,
    };
  }

  // Rule 7: Off-topic / injection messages redirect and never count as hints.
  if (aiResponse.status === "off_topic") {
    return {
      status: "off_topic",
      feedback,
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    };
  }

  // Rules 3 & 4: Max 1 neutral clarification question; clarification is not a hint.
  if (aiResponse.status === "needs_clarification" && !clarificationUsed) {
    return {
      status: "needs_clarification",
      feedback,
      misconception,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    };
  }

  // Rule 5 & 6: Partial counts as incorrect; if clarification was already used,
  // only Hint 1 may be given during the run (Turn 3 handles full reveal above).
  const effectiveStatus =
    aiResponse.status === "needs_clarification"
      ? "incorrect"
      : aiResponse.status;

  const maxAllowedHint: 1 | 2 = clarificationUsed ? 1 : 2;
  const nextHintNumber: 1 | 2 =
    priorHintsUsed === 0 ? 1 : maxAllowedHint;

  const candidateHint = aiResponse.hint
    ? scrubSecrets(aiResponse.hint.trim(), secretApiKey)
    : "";

  const safeHint =
    candidateHint.length > 0 && !containsSolutionSpoiler(candidateHint)
      ? candidateHint
      : DETERMINISTIC_HINTS[nextHintNumber];

  const studentAlreadyMentionedFinalIndex =
    /\b(?:index\s*5|mid\s*=\s*5|array\[5\])\b/i.test(studentMessage);

  const safeFeedback =
    !studentAlreadyMentionedFinalIndex && containsSolutionSpoiler(feedback)
      ? "Your reasoning needs another check on the midpoint bounds before reaching the final answer. Review the hint below and try the next step."
      : feedback;

  return {
    status: effectiveStatus,
    feedback: safeFeedback,
    misconception,
    hint: safeHint,
    hint_number: nextHintNumber,
    should_reveal_solution: false,
  };
}

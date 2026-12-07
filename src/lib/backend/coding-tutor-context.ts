import type { TutorLanguagePreference } from "./tutor-language";
import type { CodeLanguage } from "@/lib/shared/code-languages";
import { BINARY_SEARCH_LESSON } from "@/lib/shared/constants";
import type { AssessmentEvidence, AssessmentSession } from "./assessment";
import type { LearningState } from "./learning/state";
import type { CodingTutorSolution } from "./coding-tutor-contract";

export const MAX_HISTORY_CHARS = 24_000;
export const MAX_HISTORY_EXCHANGES = 8;

export interface CodingTutorContext {
  activeProblem: string;
  preset?: "binary-search-31";
  learnerCode?: string;
  learnerCodeLanguage?: CodeLanguage;
  activeTopic?: string;
  learning?: LearningState;
  languagePreference?: TutorLanguagePreference;
  assessment?: AssessmentSession;
  assessmentEvidence?: AssessmentEvidence[];
  latestSolution?: Omit<CodingTutorSolution, "edge_cases">;
  history: { learner: string; tutor: string }[];
}

export const BINARY_SEARCH_PRESET = [
  BINARY_SEARCH_LESSON.practiceQuestion,
  `Sorted array: [${BINARY_SEARCH_LESSON.array.join(", ")}]`,
].join("\n");

export function appendDiscussion(
  context: CodingTutorContext,
  learner: string,
  tutor: string
): CodingTutorContext {
  const history = [...context.history, { learner, tutor }].slice(-MAX_HISTORY_EXCHANGES);
  let characters = history.reduce((total, entry) => total + entry.learner.length + entry.tutor.length, 0);
  while (characters > MAX_HISTORY_CHARS) {
    const oldest = history.shift()!;
    characters -= oldest.learner.length + oldest.tutor.length;
  }
  return { ...context, history };
}

export function extractFencedCode(message: string): string | undefined {
  const blocks = Array.from(
    message.matchAll(/^`{3,}[^\r\n`]*\r?\n[\s\S]*?^`{3,}[ \t]*(?=\r?$)/gm),
    ([block]) => block
  );
  return blocks.length ? blocks.join("\n") : undefined;
}

import type { ChatTurnMessage, RunSummaryData } from "@/types/learning";

interface BuildRunSummaryInput {
  messages: ChatTurnMessage[];
  turnCount: number;
  hintsUsed: number;
  solutionRevealed: boolean;
}

/**
 * Generates an evidence-based run summary from the real backend evaluations
 * recorded during the current run.
 */
export function buildRunSummary({
  messages,
  turnCount,
  hintsUsed,
  solutionRevealed,
}: BuildRunSummaryInput): RunSummaryData {
  const tutorTurns = messages.filter(
    (
      msg
    ): msg is ChatTurnMessage & {
      evaluation: NonNullable<ChatTurnMessage["evaluation"]>;
    } => msg.role === "tutor" && Boolean(msg.evaluation)
  );

  const lastEval = tutorTurns.at(-1)?.evaluation;
  const misconceptions = Array.from(
    new Set(
      tutorTurns
        .map((t) => t.evaluation.misconception)
        .filter((m): m is string => Boolean(m))
    )
  );

  const hadCorrect = tutorTurns.some((t) => t.evaluation.status === "correct");
  const hadPartial = tutorTurns.some((t) => t.evaluation.status === "partial");

  if (hadCorrect && hintsUsed === 0 && !solutionRevealed) {
    return {
      label: "Demonstrated Understanding",
      understood: `Completed the Binary Search trace accurately in ${turnCount} ${turnCount === 1 ? "turn" : "turns"} with 0 hints, applying floor midpoints, bound updates, and zero-based indexing.`,
      gap: "None detected.",
      recommendation:
        "Absent-target tracing extension: Trace Binary Search on [3, 8, 12, 17, 23, 31, 38, 42, 56] for target 25 to verify how low > high terminates when an element is absent.",
      finalStatus: "correct",
    };
  }

  if (hadCorrect && !solutionRevealed) {
    const hasGap = misconceptions.length > 0;
    return {
      label: "Developing",
      understood: `Reached the correct Binary Search trace for target 31 across ${turnCount}/3 turns after using ${hintsUsed}/2 progressive hint(s).`,
      gap: hasGap
        ? misconceptions.join("; ")
        : "Needed progressive hint scaffolding to connect intermediate midpoint updates.",
      recommendation: hasGap
        ? `Re-trace finding 31 on paper focusing specifically on "${misconceptions[0]}" without hints.`
        : "Absent-target tracing extension: Trace Binary Search on [3, 8, 12, 17, 23, 31, 38, 42, 56] for target 25 without hints.",
      finalStatus: "correct",
    };
  }

  const understoodText =
    turnCount === 0
      ? "No reasoning steps were submitted before revealing the worked solution."
      : hadPartial
        ? `Demonstrated partial progress across ${turnCount}/3 turns (such as initial bounds or target location), while requiring the worked solution to complete the full trace.`
        : `Submitted ${turnCount}/3 turn(s), though an accurate Binary Search trace was not yet established before the worked solution was revealed.`;

  const gapText =
    misconceptions.length > 0
      ? misconceptions.join("; ")
      : "Missing or incorrect intermediate midpoint steps (mid = floor((low + high) / 2), low = mid + 1, high = mid - 1).";

  return {
    label: "Getting Started",
    understood: understoodText,
    gap: gapText,
    recommendation:
      "Review the 3-step reference trace above, then click Start New Run and explain each low, high, and mid transition in your own words.",
    finalStatus: solutionRevealed
      ? "solution_revealed"
      : (lastEval?.status ?? "incorrect"),
  };
}

// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BINARY_SEARCH_PROBLEM } from "@/lib/backend/binary-search-problem";
import { BINARY_SEARCH_LESSON } from "@/lib/shared/constants";
import {
  BINARY_SEARCH_EXECUTION_FRAMES,
  EXECUTION_LANGUAGE_ORDER,
  EXECUTION_LANGUAGES,
  getActiveLineForLanguage,
  type ExecutionAction,
  type ExecutionLanguageId,
} from "@/lib/shared/execution-frames";
import { tokenizeCodeLine } from "@/lib/shared/syntax-highlight";

describe("Binary Search Execution Lab deterministic model and 5-language mappings", () => {
  it("keeps array, target, initial bounds, and expected trace consistent across backend & frontend", () => {
    expect(BINARY_SEARCH_PROBLEM.array).toEqual([3, 8, 12, 17, 23, 31, 38, 42, 56]);
    expect(BINARY_SEARCH_LESSON.array).toEqual(BINARY_SEARCH_PROBLEM.array);
    expect(BINARY_SEARCH_PROBLEM.target).toBe(31);
    expect(BINARY_SEARCH_LESSON.target).toBe(31);
    expect(BINARY_SEARCH_PROBLEM.initialLow).toBe(0);
    expect(BINARY_SEARCH_PROBLEM.initialHigh).toBe(8);
    expect(BINARY_SEARCH_PROBLEM.expectedFinalIndex).toBe(5);
    expect(BINARY_SEARCH_PROBLEM.expectedInspectedCount).toBe(3);
  });

  it("initializes low = 0, high = 8 and inspects midpoints [4, 6, 5] with values [23, 38, 31]", () => {
    const initFrame = BINARY_SEARCH_EXECUTION_FRAMES.find((f) => f.action === "init");
    expect(initFrame).toBeDefined();
    expect(initFrame?.low).toBe(0);
    expect(initFrame?.high).toBe(8);

    const midFrames = BINARY_SEARCH_EXECUTION_FRAMES.filter((f) => f.action === "mid");
    expect(midFrames).toHaveLength(3);
    expect(midFrames.map((f) => f.mid)).toEqual([4, 6, 5]);
    expect(midFrames.map((f) => f.inspectedValue)).toEqual([23, 38, 31]);

    const finalFrame = BINARY_SEARCH_EXECUTION_FRAMES.at(-1);
    expect(finalFrame?.action).toBe("returnFound");
    expect(finalFrame?.foundIndex).toBe(5);
    expect(finalFrame?.comparisonsCount).toBe(3);
  });

  it("updates search boundaries accurately and reflects eliminated index ranges", () => {
    const updateLowFrame = BINARY_SEARCH_EXECUTION_FRAMES.find(
      (f) => f.action === "updateLow"
    );
    expect(updateLowFrame).toMatchObject({
      low: 5,
      high: 8,
      mid: null,
    });
    expect(updateLowFrame?.comparison).toContain("Eliminated [0..4]");

    const updateHighFrame = BINARY_SEARCH_EXECUTION_FRAMES.find(
      (f) => f.action === "updateHigh"
    );
    expect(updateHighFrame).toMatchObject({
      low: 5,
      high: 5,
      mid: null,
    });
    expect(updateHighFrame?.comparison).toContain("Eliminated [6..8]");

    // Verify eliminated index checks directly match Execution Lab UI calculation
    const arrayIndices = BINARY_SEARCH_PROBLEM.array.map((_, i) => i);
    const activeIndicesFrame1 = arrayIndices.filter(
      (i) => i >= updateLowFrame!.low! && i <= updateLowFrame!.high!
    );
    const eliminatedIndicesFrame1 = arrayIndices.filter(
      (i) => i < updateLowFrame!.low! || i > updateLowFrame!.high!
    );
    expect(eliminatedIndicesFrame1).toEqual([0, 1, 2, 3, 4]);
    expect(activeIndicesFrame1).toEqual([5, 6, 7, 8]);

    const eliminatedIndicesFrame2 = arrayIndices.filter(
      (i) => i < updateHighFrame!.low! || i > updateHighFrame!.high!
    );
    expect(eliminatedIndicesFrame2).toEqual([0, 1, 2, 3, 4, 6, 7, 8]);
  });

  it("maintains valid sequential execution frames and binary search invariants across every step", () => {
    expect(BINARY_SEARCH_EXECUTION_FRAMES.length).toBeGreaterThanOrEqual(10);

    let prevComparisons = 0;
    BINARY_SEARCH_EXECUTION_FRAMES.forEach((frame, index) => {
      expect(frame.step).toBe(index);
      expect(frame.title.trim().length).toBeGreaterThan(0);
      expect(frame.explanation.trim().length).toBeGreaterThan(0);
      expect(frame.comparisonsCount).toBeGreaterThanOrEqual(prevComparisons);
      prevComparisons = frame.comparisonsCount;

      if (frame.low !== null && frame.high !== null) {
        expect(frame.low).toBeLessThanOrEqual(frame.high);
      }
      if (frame.mid !== null) {
        expect(frame.low).not.toBeNull();
        expect(frame.high).not.toBeNull();
        expect(frame.mid).toBe(Math.floor((frame.low! + frame.high!) / 2));
        expect(frame.inspectedValue).toBe(BINARY_SEARCH_PROBLEM.array[frame.mid]);
      }
    });
  });

  it("maps every execution action to accurate source lines across C, C++, Java, Python, and JavaScript", () => {
    const expectedLangs: ExecutionLanguageId[] = ["python", "javascript", "java", "cpp", "c"];
    expect(EXECUTION_LANGUAGE_ORDER).toEqual(expectedLangs);

    const actions: ExecutionAction[] = [
      "call",
      "init",
      "while",
      "mid",
      "eq",
      "returnFound",
      "lt",
      "updateLow",
      "updateHigh",
    ];

    const expectedSnippets: Record<ExecutionAction, RegExp> = {
      call: /binarySearch|binary_search/,
      init: /\blow\b.*\b0\b.*\bhigh\b|\blow\b,\s*\bhigh\b\s*=\s*0/,
      while: /while.*low <= high/,
      mid: /mid\s*=.*\/\s*2|\/\/\s*2/,
      eq: /arr\[mid\]\s*={2,3}\s*target/,
      returnFound: /return mid/,
      lt: /arr\[mid\]\s*<\s*target/,
      updateLow: /low\s*=\s*mid\s*\+\s*1/,
      updateHigh: /high\s*=\s*mid\s*-\s*1/,
    };

    for (const lang of expectedLangs) {
      const spec = EXECUTION_LANGUAGES[lang];
      expect(spec.lines.length).toBeGreaterThanOrEqual(11);

      // Line numbers must be 1..N contiguous
      spec.lines.forEach((line, idx) => {
        expect(line.lineNumber).toBe(idx + 1);
      });

      // Every action line must resolve to the matching statement in this language
      for (const action of actions) {
        const mappedLineNumber = spec.lineMap[action];
        const lineObj = spec.lines.find((l) => l.lineNumber === mappedLineNumber);
        expect(lineObj, `${lang}:${action} missing line ${mappedLineNumber}`).toBeDefined();
        expect(lineObj!.code).toMatch(expectedSnippets[action]);
      }

      // Every execution frame resolves cleanly via getActiveLineForLanguage and preserves shared variables
      for (const frame of BINARY_SEARCH_EXECUTION_FRAMES) {
        const activeLine = getActiveLineForLanguage(lang, frame);
        expect(activeLine).toBeGreaterThanOrEqual(1);
        expect(activeLine).toBeLessThanOrEqual(spec.lines.length);
      }
    }
  });

  it("losslessly tokenizes all 5 programming languages with syntax token kinds", () => {
    for (const lang of EXECUTION_LANGUAGE_ORDER) {
      const spec = EXECUTION_LANGUAGES[lang];
      const combinedKinds = new Set<string>();

      for (const line of spec.lines) {
        const tokens = tokenizeCodeLine(line.code, lang);
        const reconstructed = tokens.map((t) => t.text).join("");
        expect(reconstructed).toBe(line.code);
        tokens.forEach((t) => combinedKinds.add(t.kind));
      }

      expect(combinedKinds.has("keyword")).toBe(true);
      expect(combinedKinds.has("number")).toBe(true);
      expect(combinedKinds.has("operator")).toBe(true);
      expect(combinedKinds.has("builtin")).toBe(true);
    }
  });
});

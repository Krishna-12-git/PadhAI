// @vitest-environment node
import { describe, expect, it } from "vitest";
import { searchWalkthrough, illustrativeWalkthrough, validateWalkthrough } from "@/lib/visualizations/walkthrough";
import type { Visualization } from "@/lib/visualizations/schema";

const source = "def visit(n):\n    if n:\n        return visit(n - 1)\n    return 0";
const base = { line: 1, explanation: "Enter." };
const diagram = { version: 1, title: "Small example", description: "Inspect values." } as const;

describe("educational walkthrough validation", () => {
  it("tracks recursion, distinct stacks, branch decisions, and variable changes", () => {
    const w = illustrativeWalkthrough([
      { ...base, call: "visit(1)" },
      { ...base, line: 2, variables: [{ name: "n", value: 1 }], condition: { expression: "n", result: true }, iteration: 1 },
      { ...base, line: 2, variables: [{ name: "n", value: 0 }], iteration: 2 },
      { ...base, call: "visit(0)" },
      { ...base, line: 4, returns: true, output: "0" },
      { ...base, line: 3, returns: true },
    ], source, "worked");
    const frames = validateWalkthrough(w)?.frames;
    expect(frames?.[2]).toMatchObject({ changed: ["n"], iteration: 2 });
    expect(frames?.[4].stack).toEqual(["visit(1)", "visit(0)"]);
    expect(frames?.[5].stack).toEqual(["visit(1)"]);
  });

  const invalidSteps = [
    [{ ...base, line: 6 }], [{ ...base, line: 2 }], [{ ...base, returns: true }],
    [{ ...base, call: "f", returns: true }], [{ ...base, call: "unclosed" }],
    [{ ...base, variables: [{ name: "n", value: 1 }, { name: "n", value: 2 }] }],
    [{ ...base, variables: Array.from({ length: 9 }, (_, i) => ({ name: String(i), value: i })) }],
    Array.from({ length: 9 }, () => ({ ...base, call: "f" })),
    Array.from({ length: 27 }, () => base),
    [{ ...base, extra: "unknown" }],
    [{ ...base, iteration: 0 }],
    [{ ...base, structure: { ...diagram, type: "graph", action: "static", directed: false, nodes: [{ id: "a", value: "A" }], edges: [["a", "b"]] } }],
    [{ ...base, structure: { ...diagram, type: "array", values: [1], operations: [{ op: "visit", at: 0 }] } }],
    [{ ...base, structure: { ...diagram, type: "array", values: [1] }, activeIndex: 1 }],
  ];
  invalidSteps.forEach((steps, index) => {
    it(`rejects invalid source, variable, stack or structure case ${index + 1}`, () => {
      expect(illustrativeWalkthrough(steps, "x = 1\n\nx += 1", "worked")).toBeUndefined();
    });
  });

  it("supports CRLF source, shrinks the guided prefix and validates worked completion independently", () => {
    const steps = [{ ...base, call: "visit(1)", output: "Hidden" }, { ...base, line: 2 }, { ...base, line: 4, returns: true }];
    const guided = illustrativeWalkthrough(steps, source.replaceAll("\n", "\r\n"), "guided");
    expect(guided?.steps).toHaveLength(2);
    expect(guided?.steps[0]).not.toHaveProperty("output");
    expect(validateWalkthrough({ ...guided, steps })).toBeUndefined();
    expect(illustrativeWalkthrough(steps.slice(0, 2), source, "worked")).toBeUndefined();
  });

  it("bounds source lines and total UTF-8 payload", () => {
    expect(illustrativeWalkthrough([base], "x\n".repeat(120), "worked")).toBeUndefined();
    const long = { ...base, explanation: "ह".repeat(280), output: "ह".repeat(240) };
    expect(illustrativeWalkthrough(Array.from({ length: 26 }, () => long), "x", "worked")).toBeUndefined();
  });

  it.each([8, 9])("derives deterministic found and missing search frames for %s", (target) => {
    const viz: Visualization = {
      playback: "worked", plan: { ...diagram, type: "algorithm", algorithm: "binary", values: [1, 5, 8], target },
    };
    const walkthrough = searchWalkthrough(viz);
    expect(walkthrough?.source).toContain("def binary_search");
    expect(walkthrough?.steps[1]).toMatchObject({ iteration: 1, activeIndex: 1, condition: { result: false } });
    expect(walkthrough?.steps.at(-1)?.output).toBe(target === 8 ? "2" : "-1");
    expect(searchWalkthrough({ ...viz, playback: "guided" })?.steps).toHaveLength(2);
  });

  it("derives linear-search comparisons and terminal output for unsorted and duplicate values", () => {
    const visualization: Visualization = {
      playback: "worked", plan: { ...diagram, type: "algorithm", algorithm: "linear", values: [8, 1, 8], target: 8 },
    };
    const worked = searchWalkthrough(visualization);
    expect(worked?.source).toContain("enumerate(values)");
    expect(worked?.steps[1]).toMatchObject({
      line: 3, iteration: 1, activeIndex: 0, condition: { expression: "value == target", result: true },
      variables: [{ name: "target", value: 8 }, { name: "index", value: 0 }, { name: "value", value: 8 }],
    });
    expect(worked?.steps.at(-1)).toMatchObject({ line: 4, output: "0", returns: true });
    expect(searchWalkthrough({ ...visualization, playback: "guided" })?.steps).toHaveLength(1);
  });

  it("rejects unsorted reference inputs", () => {
    expect(searchWalkthrough({ playback: "worked", plan: {
      ...diagram, type: "algorithm", algorithm: "binary", values: [8, 1], target: 8,
    } })).toBeUndefined();
  });
});

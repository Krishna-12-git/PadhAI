import { describe, expect, it } from "vitest";
import { buildFrames, layeredPositions, validateVisualization } from "@/lib/visualizations/engine";
import { parseVisualization } from "@/lib/backend/visualization-prompt";

const meta = { version: 1, title: "Example", description: "Work through a small structure." };
const root = { id: "r", value: 5, left: "l", right: "h" };
const left = { id: "l", value: 2 };
const right = { id: "h", value: 7 };
function frames(plan: object) {
  const visualization = validateVisualization({ ...meta, ...plan }, "worked");
  return visualization && buildFrames(visualization);
}

describe("educational visualization plans and deterministic operations", () => {
  it("rejects unknown fields, oversized values, markup and invalid array indices", () => {
    for (const invalid of [
      { values: [1, 2], html: "<div>" }, { values: Array(17).fill(1) }, { values: ["<script>alert(1)</script>"] },
      { values: [1], operations: [{ op: "swap", a: 0, b: 2 }] },
      { values: [1], operations: [{ op: "range", from: 1, to: 0 }] },
    ]) expect(frames({ type: "array", ...invalid })).toBeUndefined();
    const valid = frames({ type: "array", values: ["a", "b"], operations: [
      { op: "compare", a: 0, b: 1 }, { op: "swap", a: 0, b: 1 }, { op: "range", from: 0, to: 1 },
    ] });
    expect(valid?.[2].items.map(({ id }) => id)).toEqual(["i1", "i0"]);
    expect(valid?.[3].range).toEqual([0, 1]);
  });

  it.each(["bubble", "selection", "insertion"])("preserves item identities and completes %s sort", (algorithm) => {
    const steps = frames({ type: "algorithm", algorithm, values: [5, -3, 0, 5, -9, 2] })!;
    expect(steps.at(-1)?.items.map(({ value }) => value)).toEqual([-9, -3, 0, 2, 5, 5]);
    expect(steps.length).toBeLessThanOrEqual(32);
    for (const step of steps) expect(step.items.map(({ id }) => id).sort()).toEqual(["i0", "i1", "i2", "i3", "i4", "i5"]);
  });

  it("only accepts sorted binary input and models search results from the data", () => {
    expect(frames({ type: "algorithm", algorithm: "binary", values: [2, 1], target: 1 })).toBeUndefined();
    const binary = frames({ type: "algorithm", algorithm: "binary", values: [-3, 2, 7, 9, 12], target: 9 })!;
    expect(binary.filter((frame) => frame.operation === "visit").map((frame) => frame.active)).toEqual([["i2"], ["i3"]]);
    expect(binary.at(-1)?.operation).toBe("found");
    expect(frames({ type: "algorithm", algorithm: "linear", values: [2, 1], target: 9 })?.at(-1)?.operation).toBe("missing");
  });

  it("checks cycles, disconnected and multiply parented trees and strict BST ancestor bounds", () => {
    const plan = { type: "tree", root: "r", ordering: "bst", action: "static" };
    for (const nodes of [
      [{ ...root, right: "l" }, left],
      [root, { ...left, left: "r" }, right],
      [root, { ...left, right: "bad" }, right, { id: "bad", value: 6 }],
      [root, { ...left, right: "dup" }, right, { id: "dup", value: 5 }],
      [root, left, right, { id: "lost", value: 8 }],
    ]) expect(frames({ ...plan, nodes })).toBeUndefined();
    expect(frames({ ...plan, action: "insert", target: 5, nodes: [root, left, right] })).toBeUndefined();
    const inserted = frames({ ...plan, action: "insert", target: 6, nodes: [root, left, right] })?.at(-1);
    expect(inserted?.edges?.at(-1)).toMatchObject({ from: "h", side: "left" });
  });

  it.each([
    ["inorder", ["l", "r", "h"]], ["preorder", ["r", "l", "h"]], ["postorder", ["l", "h", "r"]], ["levelorder", ["r", "l", "h"]],
  ])("derives %s traversal from node relationships", (action, order) => {
    const data = frames({ type: "tree", root: "r", nodes: [root, left, right], ordering: "bst", action });
    expect(data?.slice(1).map((frame) => frame.active?.[0])).toEqual(order);
  });

  it("validates directed and undirected edges and highlights actual traversal edges", () => {
    const nodes = ["A", "B", "C", "D"].map((id) => ({ id, value: id }));
    const edges = [["A", "B", 3], ["A", "C"], ["B", "D"]];
    const graph = { type: "graph", nodes, edges, start: "A", directed: true };
    const bfs = frames({ ...graph, action: "bfs" });
    const dfs = frames({ ...graph, action: "dfs" });
    expect(bfs?.slice(1).map((frame) => frame.active?.[0])).toEqual(["A", "B", "C", "D"]);
    expect(dfs?.slice(1).map((frame) => frame.active?.[0])).toEqual(["A", "B", "D", "C"]);
    expect(bfs?.[1].frontier).toEqual(["B", "C"]);
    expect(bfs?.[2].frontier).toEqual(["C", "D"]);
    expect(bfs?.[2].edges?.[0]).toMatchObject({ weight: 3, highlighted: true });
    expect(frames({ ...graph, action: "bfs", edges: [["A", "missing"]] })).toBeUndefined();
    expect(frames({ ...graph, action: "bfs", directed: false, edges: [["A", "B"], ["B", "A"]] })).toBeUndefined();
    expect(frames({ ...graph, action: "bfs", start: "B" })?.slice(1).map((frame) => frame.active?.[0])).toEqual(["B", "D"]);
  });

  it("constructs valid next and previous links after insert, reverse and delete", () => {
    const list = { type: "list", doubly: true, nodes: [left, right] };
    const output = frames({ ...list, operations: [{ op: "insert", id: "k", value: 6, at: 1 }, { op: "reverse" }, { op: "delete", at: 0 }] });
    expect(output?.[1].edges).toContainEqual({ from: "k", to: "l", direction: "backward" });
    expect(output?.at(-1)?.items.map(({ id }) => id)).toEqual(["k", "l"]);
    expect(output?.at(-1)?.items.at(-1)?.role).toContain("next = null");
    expect(frames({ ...list, operations: [{ op: "insert", id: "l", value: 1, at: 0 }] })).toBeUndefined();
    expect(frames({ ...list, nodes: [{ ...left, next: "l" }] })).toBeUndefined();
  });

  it("uses LIFO and FIFO and rejects mismatched operations and missing items", () => {
    const base = { type: "linear", values: [1, 2] };
    expect(frames({ ...base, structure: "stack", operations: [{ op: "push", value: 3 }, { op: "pop" }] })?.at(-1)?.items.map(({ value }) => value)).toEqual([1, 2]);
    expect(frames({ ...base, structure: "queue", operations: [{ op: "enqueue", value: 3 }, { op: "dequeue" }] })?.at(-1)?.items.map(({ value }) => value)).toEqual([2, 3]);
    expect(frames({ ...base, structure: "stack", operations: [{ op: "enqueue", value: 3 }] })).toBeUndefined();
    expect(frames({ ...base, values: [], structure: "queue", operations: [{ op: "dequeue" }] })).toBeUndefined();
  });

  it("validates the recursion call graph and models entry and return separately", () => {
    const calls = [{ id: "r", call: "f(1)", result: 1 }, { id: "b", parent: "r", call: "f(0)", result: 0 }];
    expect(frames({ type: "recursion", calls })?.slice(1).map(({ operation }) => operation)).toEqual(["call", "call", "return", "return"]);
    expect(frames({ type: "recursion", calls })?.at(-1)?.items[1].role).toBe("↩ 0");
    expect(frames({ type: "recursion", calls: [...calls, { id: "c", parent: "c", call: "f(2)" }] })).toBeUndefined();
  });

  it("requires bounded DP coordinates and previously available dependencies", () => {
    const plan = { type: "dp", rows: 1, cols: 3, initial: [{ at: [0, 0], value: 1 }] };
    const valid = frames({ ...plan, updates: [{ at: [0, 1], from: [[0, 0]], value: 2 }] });
    expect(valid?.at(-1)).toMatchObject({ active: ["0,1"], visited: ["0,0"] });
    expect(frames({ ...plan, updates: [{ at: [0, 3], from: [[0, 0]], value: 2 }] })).toBeUndefined();
    expect(frames({ ...plan, updates: [{ at: [0, 1], from: [[0, 2]], value: 2 }] })).toBeUndefined();
    expect(frames({ ...plan, updates: [{ at: [0, 0], from: [[0, 0]], value: 2 }] })).toBeUndefined();
    expect(frames({ ...plan, rows: 6, cols: 8, updates: [] })).toBeUndefined();
  });

  it("bounds serialized plans and keeps a stable, ordered tree layout", () => {
    const value = { ...meta, type: "tree", root: "r", nodes: [root, left, right], ordering: "bst", action: "static" };
    expect(parseVisualization(JSON.stringify(value) + " ".repeat(8192), false, "")).toBeUndefined();
    const frame = frames(value)![0];
    const first = layeredPositions(frame.items, frame.edges!);
    expect(layeredPositions(frame.items, frame.edges!)).toEqual(first);
    expect(first.points.get("l")!.x).toBeLessThan(first.points.get("h")!.x);
    expect(first.points.get("r")!.y).toBeLessThan(first.points.get("l")!.y);
  });

  it("keeps terminal search frames and manual future table values out of guided playback", () => {
    const data = { ...meta, type: "algorithm", algorithm: "binary", values: [1, 2, 3], target: 2 };
    const guided = parseVisualization(JSON.stringify(data), true, "")!;
    expect(buildFrames(guided)?.map((frame) => frame.operation)).toEqual(["initial"]);
    expect(frames(data)?.at(-1)?.operation).toBe("found");
    const dp = { ...meta, type: "dp", rows: 1, cols: 2, updates: [
      { at: [0, 0], value: 1, from: [] }, { at: [0, 1], value: 92, from: [[0, 0]] },
    ] };
    expect(JSON.stringify(parseVisualization(JSON.stringify(dp), true, ""))).not.toContain("92");
  });
});

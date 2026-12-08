// @vitest-environment node
import { expect, it } from "vitest";
import { adaptiveTurn, inspectAdaptiveReply, parseAdaptiveReply } from "@/lib/backend/hosted-pilot/adaptive";

const english = { language: "English", script: "Latin" } as const;
const opening = "I think magnetic force only pulls.";
const reply = JSON.stringify({
  kind: "explanation", prose: "Like poles repel.", topic: "magnetic force",
  learning: { strategy: "example", misconception: {
    concept: "magnetism", summary: "Believes magnets only attract", status: "open",
    evidence: { from: "message", quote: "magnetic force only pulls" },
  }, familiarity: {
    summary: "Fabricated", level: "demonstrated_here", evidence: { from: "message", quote: "Unsaid evidence" },
  } },
});
const history = [{ role: "user", content: opening }, { role: "assistant", content: reply }] as const;

it("grounds observations, adapts a confused follow-up and discards prior topic state on a switch", () => {
  const next = adaptiveTurn([...history], "I am still confused. Explain in Roman Hindi.", english, "");
  expect(next.instructions).toContain("Hindi in Latin");
  expect(next.instructions).toContain("change the method or example");
  expect(next.instructions).not.toContain("Suggested teaching strategy: example");
  expect(next.context.learning?.misconceptions).toHaveLength(1);
  expect(next.context.learning?.familiarity).toBeUndefined();
  const changed = adaptiveTurn([...history], "Could we intentionally switch to geometry? Use English.", english, "");
  expect(changed.context).toEqual({ history: [], language: english });
  expect(adaptiveTurn([], "New chat question", english, "").context.learning).toBeUndefined();
});

it("keeps valid prose, validates diagram structure, and enforces explicit solution mode", () => {
  const ctx = { history: [], language: english };
  const diagram = { version: 1, type: "algorithm", title: "Search", description: "Compare the middle.",
    algorithm: "binary", values: [1, 5, 9], target: 9 };
  const response = { kind: "explanation", prose: "Inspect the middle.", visualIntent: "diagram", diagram };
  const parse = (data: object) => parseAdaptiveReply(JSON.stringify(data), "Search", "discussion", ctx, "");
  expect(parse(response)?.diagram?.playback).toBe("guided");
  expect(parse({ ...response, diagram: { ...diagram, values: [9, 1, 5] } })).toMatchObject({ prose: response.prose });
  expect(parse({ ...response, diagram: { ...diagram, values: [9, 1, 5] } })?.diagram).toBeUndefined();
  expect(parse({ ...response, kind: "hint" })?.diagram).toBeUndefined();
  expect(parse({ ...response, kind: "solution" })).toBeUndefined();
  expect(parse({ ...response, prose: "<svg>fake</svg>" })).toBeUndefined();
  expect(parseAdaptiveReply('{"prose":"Worked calculation.","kind":"solution"}', "exercise", "solution", ctx, "")?.kind)
    .toBe("solution");
});

it("accepts only valid educational trace steps against explicit source", () => {
  const value = JSON.stringify({ kind: "explanation", prose: "Start at zero.", visualIntent: "trace",
    trace: [{ line: 1, explanation: "Initialize total.", variables: [{ name: "total", value: 0 }] }] });
  const ctx = { history: [], language: english };
  expect(parseAdaptiveReply(value, "trace", "discussion", ctx, "", "total = 0")?.walkthrough?.origin).toBe("illustrative");
  expect(parseAdaptiveReply(value, "trace", "discussion", ctx, "")?.walkthrough).toBeUndefined();
  expect(parseAdaptiveReply(value, "trace", "discussion", ctx, "", "\n")?.walkthrough).toBeUndefined();
});

it("accepts conversational text and drops a broken metadata trailer without exposing it", () => {
  const ctx = { history: [], language: english };
  const result = inspectAdaptiveReply("The gas contracts as it cools.\n---PADHAI-DATA---\n{broken", "Why?", "discussion", ctx, "");
  expect(result.reply?.prose).toBe("The gas contracts as it cools.");
  expect(result.diagnostics).toMatchObject({ format: "text_with_metadata", metadata: "invalid" });
  expect(inspectAdaptiveReply("Pressure stays roughly constant.", "Why?", "discussion", ctx, "").reply?.kind).toBe("explanation");
  expect(inspectAdaptiveReply("Divide by three to get seven.", "Solve.", "solution", ctx, "").reply?.kind).toBe("solution");
});

it("classifies protected prose and bad envelopes without exposing their contents", () => {
  const ctx = { history: [], language: english };
  for (const [source, expected] of [
    ['```json\n{"kind":"explanation"}\n```', "missing_prose"],
    ["<script>PRIVATE</script>", "protected_prose"],
    ["Secret is PRIVATE.", "protected_prose"],
  ]) {
    const result = inspectAdaptiveReply(source, "Why?", "discussion", ctx, "PRIVATE");
    expect(result).toMatchObject({ rejection: expected });
    expect(JSON.stringify(result)).not.toContain("PRIVATE");
  }
});

it("strips the split metadata marker observed in the Hindi pilot", () => {
  const input = 'मूलधन पर ब्याज लगता है।\n\n---\nPADHAI-DATA---\n{"learning":{"strategy":"example-based"}}';
  const result = inspectAdaptiveReply(input, "कैसे?", "discussion", { history: [] }, "");
  expect(result.reply?.prose).toBe("मूलधन पर ब्याज लगता है।");
  expect(result.diagnostics).toMatchObject({ metadata: "parsed", learning: "dropped" });
});

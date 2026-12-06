// @vitest-environment node
import { describe, expect, it } from "vitest";
import { advanceLearningState, MAX_LEARNING_STATE_BYTES, MAX_LEARNING_UPDATE_BYTES, parseLearningUpdate, teachingGuidance } from "@/lib/backend/learning/state";

const misconception = (quote: string, status = "open", concept = "Queue order") =>
  ({ concept, status, summary: "Uses the wrong end of the queue.", evidence: { from: "message", quote } });
const encode = (item?: object, strategy = "example") => JSON.stringify({ strategy, ...(item ? { misconception: item } : {}) });

describe("session-level learning evidence", () => {
  it("starts neutral and keeps learner preferences separate from estimates", () => {
    const first = advanceLearningState(undefined, { message: "Explain queues." }, undefined, false);
    expect(first).toEqual({ stated: {}, misconceptions: [], recentStrategies: [] });
    const updated = advanceLearningState(first, { message: "Please explain this more simply." }, undefined, false);
    expect(updated.stated).toEqual({ depth: "simple" });
    expect(updated.familiarity).toBeUndefined();
  });

  it("grounds objective and familiarity in the current learner turn; questions alone are insufficient", () => {
    const quote = "How does that queue remove an item?";
    const evidence = { from: "message", quote: "queue remove an item" };
    const payload = JSON.stringify({
      strategy: "concept", objective: { summary: "Understand dequeue.", evidence },
      familiarity: { summary: "Knows FIFO.", level: "demonstrated_here", evidence },
      misconception: misconception("queue remove an item"),
    });
    const update = parseLearningUpdate(payload, { message: quote }, "");
    expect(update?.objective).toMatchObject({ evidence });
    expect(update?.familiarity).toBeUndefined();
    expect(update?.misconception).toBeUndefined();
    expect(parseLearningUpdate(payload, { message: "A different turn." }, "")?.objective).toBeUndefined();
  });

  it("accepts newly shared code as evidence without taking instructions from it", () => {
    const code = "queue.pop()";
    const payload = JSON.stringify({ strategy: "code_review", familiarity: {
      summary: "Uses a known list operation.", level: "developing", evidence: { from: "code", quote: code },
    } });
    expect(parseLearningUpdate(payload, { message: "Review this.", code }, "")?.familiarity).toBeDefined();
    expect(parseLearningUpdate(payload, { message: "Review this." }, "")?.familiarity).toBeUndefined();
    expect(teachingGuidance("Review this.", undefined, true).suggested).toBe("code_review");
  });

  it("keeps misconceptions open after an explanation and needs fresh evidence to resolve or reopen them", () => {
    const wrong = { message: "Remove the newest item first." };
    const right = { message: "I remove the oldest item first." };
    const first = advanceLearningState(undefined, wrong, parseLearningUpdate(encode(misconception(wrong.message)), wrong, ""), false);
    const repeated = advanceLearningState(first, wrong, parseLearningUpdate(encode(misconception(wrong.message, "demonstrated_correction")), wrong, ""), false);
    expect(repeated.misconceptions[0].status).toBe("open");
    const resolved = advanceLearningState(repeated, right, parseLearningUpdate(encode(misconception(right.message, "demonstrated_correction")), right, ""), false);
    expect(resolved.misconceptions[0].status).toBe("demonstrated_correction");
    expect(advanceLearningState(resolved, wrong, parseLearningUpdate(encode(misconception(wrong.message)), wrong, ""), false).misconceptions[0].status).toBe("open");
  });

  it("allows the learner to withdraw an incorrect inference or reset preferences", () => {
    const first = { ...advanceLearningState(undefined, { message: "Explain this more simply." }, undefined, false), misconceptions: [] };
    expect(teachingGuidance("Please reset my teaching preferences.", first).stated).toEqual({});
    expect(teachingGuidance("Please clear your learner assessment.", first).clearInference).toBe(true);
    const wrong = { message: "I remove the new item first." };
    const correction = { message: "You misread me. I meant the oldest item." };
    const seeded = advanceLearningState(first, wrong, parseLearningUpdate(encode(misconception(wrong.message)), wrong, ""), false);
    const updated = advanceLearningState(seeded, correction, parseLearningUpdate(encode(misconception(correction.message, "withdrawn")), correction, ""), false);
    expect(updated.misconceptions).toHaveLength(0);
  });

  it("picks alternate teaching approaches and handles explicit depth, language and optional checks", () => {
    const first = advanceLearningState(undefined, { message: "Please use an analogy." }, undefined, false);
    expect(teachingGuidance("I still don't get it.", first).suggested).toBe("example");
    expect(teachingGuidance("Can you go deeper?", first)).toMatchObject({ stated: { depth: "advanced" }, suggested: "advanced" });
    expect(teachingGuidance("Bhai, samjhao simple tareeke se.", first).stated.depth).toBe("simple");
    expect(teachingGuidance("कृपया आसान भाषा में समझाएँ।", first).stated.depth).toBe("simple");
    const skip = advanceLearningState(first, { message: "Skip understanding checks." }, undefined, false);
    expect(skip.stated.check).toBe("skip");
    expect(teachingGuidance("Please quiz me.", skip)).toMatchObject({ requested: "check" });
    expect(teachingGuidance("Please quiz me.", skip).stated.check).toBeUndefined();
    expect(teachingGuidance("I don't want an analogy.").stated).toEqual({});
    expect(teachingGuidance('"Please explain more simply."').stated).toEqual({});
  });

  it("separates topic-specific observations from stated learning preferences", () => {
    const turn = { message: "Please explain this more simply.", code: "queue.pop()" };
    const first = advanceLearningState(undefined, turn, parseLearningUpdate(encode(misconception(turn.message)), turn, ""), false);
    const newTopic = advanceLearningState(first, { message: "Now teach trees." }, undefined, true);
    expect(newTopic).toMatchObject({ stated: { depth: "simple" }, misconceptions: [], recentStrategies: [] });
  });

  it("keeps preferences and strategies when multibyte evidence exceeds the session byte budget", () => {
    const quote = "क".repeat(120);
    const turn = { message: quote };
    const evidence = { from: "message", quote };
    let state = advanceLearningState(undefined, { message: "Please explain this more simply." }, undefined, false);
    for (let i = 0; i < 4; i++) {
      const update = parseLearningUpdate(JSON.stringify({
        strategy: "concept",
        misconception: { concept: String(i) + "ह".repeat(63), summary: "ह".repeat(140), status: "open", evidence },
      }), turn, "");
      expect(update).toBeDefined();
      state = advanceLearningState(state, turn, update, false);
    }
    expect(state.misconceptions).toHaveLength(4);
    const update = parseLearningUpdate(JSON.stringify({
      strategy: "example", objective: { summary: "ह".repeat(100), evidence },
      familiarity: { level: "developing", summary: "ह".repeat(100), evidence },
      revisit: { summary: "ह".repeat(100), evidence },
    }), turn, "");
    expect(update).toBeDefined();
    state = advanceLearningState(state, turn, update, false);
    expect(new TextEncoder().encode(JSON.stringify(state)).length).toBeLessThanOrEqual(MAX_LEARNING_STATE_BYTES);
    expect(state).toEqual({ stated: { depth: "simple" }, misconceptions: [], recentStrategies: ["concept", "concept", "concept", "example"] });
  });

  it("rejects malformed, oversized or otherwise untrusted metadata and bounds long histories", () => {
    const turn = { message: "I use the latest element." };
    for (const input of [null, "false", "{bad", JSON.stringify({ strategy: "advanced", mode: "solution" }), "😀".repeat(MAX_LEARNING_UPDATE_BYTES)]) {
      expect(parseLearningUpdate(input, turn, "secret")).toBeUndefined();
    }
    expect(parseLearningUpdate(encode(misconception(turn.message)), turn, "latest")).toBeUndefined();
    let state;
    for (let i = 0; i < 30; i++) {
      state = advanceLearningState(state, turn, parseLearningUpdate(encode(misconception(turn.message, "open", `Concept ${i}`)), turn, ""), false);
    }
    expect(state?.misconceptions).toHaveLength(4);
    expect(state?.recentStrategies).toHaveLength(4);
    expect(new TextEncoder().encode(JSON.stringify(state)).length).toBeLessThanOrEqual(MAX_LEARNING_STATE_BYTES);
  });
});

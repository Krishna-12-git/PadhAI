// @vitest-environment node
import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { bytes, DAY, MAX_EVENTS, MAX_STORAGE_BYTES, MAX_TOPICS, memoryContext, selectContext, topicKey } from "@/lib/learning-memory/contract";
import { decodeMemory, emptyMemory, finishReview, recordEvent, revisionTopics } from "@/lib/learning-memory/model";
import { memoryStore, type MemoryStorage } from "@/lib/learning-memory/storage";

function storage() {
  let value: string | null = null;
  let tail: Promise<unknown> = Promise.resolve();
  const adapter: MemoryStorage = {
    read: vi.fn(() => value),
    write: vi.fn((next) => { value = next; }),
    remove: vi.fn(() => { value = null; }),
    changed: vi.fn(),
    exclusive: (operation) => {
      const result = tail.then(operation);
      tail = result.catch(() => {});
      return result;
    },
  };
  return { adapter, a: memoryStore(adapter), b: memoryStore(adapter) };
}

const event = (topic = "Queues") => ({ id: randomUUID(), topic });
const wrong = { concept: "FIFO", outcome: "needs_practice", method: "objective", difficulty: "introductory" } as const;
const correct = { ...wrong, outcome: "correct" } as const;

describe("bounded browser learning memory", () => {
  it("defaults new browser-local records on without reviving paused or cleared records", async () => {
    const { a, b, adapter } = storage();
    await Promise.all([a.enableForNewLearner(), b.enableForNewLearner()]);
    expect(adapter.write).toHaveBeenCalledOnce();
    const ticket = a.read().memory!.generation;
    await b.remember(ticket, event());
    await a.clearAndPause();
    await Promise.all([b.enableForNewLearner(), b.remember(ticket, event("Trees"))]);
    expect(a.read().memory).toMatchObject({ enabled: false, topics: [], events: [] });
    expect(a.read().memory?.generation).not.toBe(ticket);
  });

  it("requires opt-in, reopens the record, and rejects old tickets after pause, deletion and clear", async () => {
    const { a, b, adapter } = storage();
    await a.remember(randomUUID(), event());
    expect(adapter.write).not.toHaveBeenCalled();
    await a.consent(true);
    const ticket = b.read().memory!.generation;
    await b.remember(ticket, event());
    await a.consent(false);
    await b.remember(ticket, event("Trees"));
    expect(a.read().memory).toMatchObject({ enabled: false, topics: [{ label: "Queues" }] });
    await b.consent(true);
    const next = a.read().memory!.generation;
    await a.deleteTopic(next, topicKey("Queues"));
    await b.remember(next, event());
    expect(b.read().memory?.topics).toEqual([]);
    const latest = b.read().memory!.generation;
    await b.clear();
    await a.remember(latest, event());
    expect(a.read()).toEqual({});
  });

  it("serializes concurrent writers and preserves both records instead of restoring a stale snapshot", async () => {
    const { a, b, adapter } = storage();
    await a.consent(true);
    const ticket = b.read().memory!.generation;
    const shared = event("Queues");
    await Promise.all([a.remember(ticket, shared), b.remember(ticket, event("Trees")), a.remember(ticket, shared)]);
    expect(b.read().memory?.topics.map(({ label }) => label)).toEqual(["Trees", "Queues"]);
    expect(adapter.write).toHaveBeenCalledTimes(3);
    const deletion = a.deleteTopic(ticket, topicKey("Queues"));
    await b.remember(ticket, event("Queues"));
    await deletion;
    expect(a.read().memory?.topics.map(({ label }) => label)).toEqual(["Trees"]);
  });

  it("reads the v1 shape, preserves unknown versions, and permits explicit corruption recovery", async () => {
    const { adapter, a } = storage();
    adapter.write(JSON.stringify({ version: 1, enabled: true, generation: randomUUID(), topics: [], events: [] }));
    expect(a.read().memory).toMatchObject({ version: 2, enabled: true, preferences: {} });
    adapter.write('{"version":99}');
    expect(a.read()).toEqual({ issue: "version" });
    await expect(a.consent(true)).rejects.toThrow();
    adapter.write("{broken");
    expect(a.read()).toEqual({ issue: "corrupt" });
    await a.clear();
    expect(a.read()).toEqual({});
  });

  it("falls back on unavailable storage and leaves the previous record intact on quota failure", async () => {
    const { a, adapter } = storage();
    await a.consent(true);
    const old = a.read().memory!;
    vi.mocked(adapter.write).mockImplementationOnce(() => { throw new DOMException("Full", "QuotaExceededError"); });
    await expect(a.remember(old.generation, event())).rejects.toThrow();
    expect(a.read().memory).toEqual(old);
    vi.mocked(adapter.read).mockImplementationOnce(() => { throw new DOMException("Blocked", "SecurityError"); });
    expect(a.read()).toEqual({ unavailable: true });
    expect(decodeMemory("x".repeat(MAX_STORAGE_BYTES + 1))).toEqual({ issue: "corrupt" });
  });

  it("keeps separate punctuation and bounds topics, recent events and practice outcomes", () => {
    expect(topicKey("  Café  Arrays ")).toBe(topicKey("CAFÉ arrays"));
    expect(topicKey("C++")).not.toBe(topicKey("C"));
    let record = emptyMemory(randomUUID(), true);
    for (let i = 0; i < 110; i++) record = recordEvent(record, record.generation, {
      ...event(i < 100 ? `Topic ${i}` : "Queues"), practice: wrong,
    }, i);
    expect(record.topics).toHaveLength(MAX_TOPICS);
    expect(record.topics[0].outcomes).toHaveLength(4);
    expect(record.events).toHaveLength(MAX_EVENTS);
    expect(bytes(JSON.stringify(record))).toBeLessThan(MAX_STORAGE_BYTES);
    expect(decodeMemory(JSON.stringify(record)).memory).toEqual(record);
  });

  it("requires evidence for progress and schedules elapsed UTC days across a DST change", () => {
    const now = Date.parse("2026-03-08T06:30:00Z");
    let memory = emptyMemory(randomUUID(), true);
    const add = (data: Partial<Parameters<typeof recordEvent>[2]>, at = now) => {
      memory = recordEvent(memory, memory.generation, { ...event(), ...data }, at);
      return memory.topics[0];
    };
    expect(add({})).not.toHaveProperty("demonstrated");
    expect(add({ practice: correct })).toMatchObject({ dueAt: now + 3 * DAY, interval: 3, reviewSource: "practice" });
    expect(add({ practice: correct }, now + 3 * DAY)).toMatchObject({ interval: 6 });
    const misconception = { concept: "FIFO", summary: "Confuses entry order with exit order", status: "open" } as const;
    expect(add({ misconception }).dueAt).toBe(now);
    const feedback = add({ practice: { ...correct, method: "ai" } });
    expect(feedback).toMatchObject({ misconceptions: [misconception], interval: 1, dueAt: now + DAY });
    expect(revisionTopics([feedback], now + DAY - 1)).toEqual([]);
    expect(revisionTopics([feedback], now + DAY)).toEqual([feedback]);
    expect(revisionTopics([feedback], now - 16 * DAY)).toEqual([feedback]);
    const review = finishReview(feedback, now + DAY);
    expect(review).toMatchObject({ reviewSource: "explicit", dueAt: now + 2 * DAY, misconceptions: [misconception], outcomes: feedback.outcomes });
    expect(review.demonstrated).toBeUndefined();
    const context = selectContext(review, { language: "Hindi" });
    expect(memoryContext.parse(context)).toMatchObject({ topic: "Queues", openConcept: "FIFO", preferences: { language: "Hindi" } });
    expect(context).not.toHaveProperty("outcomes");
  });
});

describe("learning memory failure boundaries", () => {
  it("keeps the 14-day ceiling, drops to one day on difficulty, and rejects invalid dates", () => {
    const now = Date.parse("2026-11-01T05:30:00Z");
    let memory = emptyMemory(randomUUID(), true);
    const submit = (practice: Parameters<typeof recordEvent>[2]["practice"], at: number) => {
      memory = recordEvent(memory, memory.generation, { ...event(), practice }, at);
      return memory.topics[0];
    };
    [3, 6, 12, 14, 14].forEach((days, i) => {
      const time = now + i * DAY;
      const topic = submit(correct, time);
      expect(topic.dueAt).toBe(time + days * DAY);
    });
    expect(submit(wrong, now).dueAt).toBe(now + DAY);
    expect(revisionTopics(memory.topics, now + DAY)).toEqual(memory.topics);
    for (const activeAt of [-1, 1.5, "2026-11-01", 8.64e15 + 1, null]) {
      expect(decodeMemory(JSON.stringify({ ...memory, topics: [{ ...memory.topics[0], activeAt }] }))).toEqual({ issue: "corrupt" });
    }
  });

  it("rejects stale topic deletion and refuses oversized writes without altering existing records", async () => {
    const { a } = storage();
    await a.consent(true);
    const before = a.read().memory!;
    await expect(a.deleteTopic(randomUUID(), "coding:queues")).rejects.toThrow("The saved topic changed.");
    await expect(a.deleteTopic(before.generation, "coding:queues")).rejects.toThrow("The saved topic changed.");
    await expect(a.update(() => ({ ...before, events: ["a".repeat(MAX_STORAGE_BYTES)] }))).rejects.toThrow("Learning memory is full.");
    expect(a.read().memory).toEqual(before);
  });

  it("trims a multibyte resume slice and rejects corrupt duplicates and unexpected stored fields", () => {
    const memory = emptyMemory(randomUUID(), true);
    const wide = "界";
    const topic = recordEvent(memory, memory.generation, {
      ...event(wide.repeat(80)), objective: wide.repeat(100),
      misconception: { concept: wide.repeat(64), summary: wide.repeat(100), status: "open" },
    }, 1).topics[0];
    const selected = selectContext(topic, { language: "Hinglish" });
    expect(selected.objective).toBeUndefined();
    expect(memoryContext.safeParse(selected).success).toBe(true);
    expect(memoryContext.safeParse({ ...selected, objective: topic.objective, openObservation: topic.misconceptions[0].summary }).success).toBe(false);
    expect(decodeMemory(JSON.stringify({ ...memory, topics: [topic, topic] }))).toEqual({ issue: "corrupt" });
    for (const forbidden of ["transcript", "source_code", "audio", "session_id", "key", "answer_key", "api_key"]) {
      expect(decodeMemory(JSON.stringify({ ...memory, topics: [{ ...topic, [forbidden]: "private" }] }))).toEqual({ issue: "corrupt" });
    }
  });
});

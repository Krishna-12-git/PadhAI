import { z } from "zod";
import { bytes, DAY, MAX_EVENTS, MAX_MISCONCEPTIONS, MAX_OUTCOMES, MAX_STORAGE_BYTES, MAX_TOPICS, preferences, topicKey, topicRecord, type MemoryEvent, type Topic } from "./contract";

const fields = {
  enabled: z.boolean(), generation: z.uuid(),
  topics: z.array(topicRecord).max(MAX_TOPICS),
  events: z.array(z.string().regex(/^[a-f0-9-]{32,64}$/u)).max(MAX_EVENTS),
};
const v1 = z.strictObject({ version: z.literal(1), ...fields });
const v2 = z.strictObject({ version: z.literal(2), ...fields, preferences });
export type Memory = z.infer<typeof v2>;
export const emptyMemory = (generation: string, enabled = false): Memory =>
  ({ version: 2, enabled, generation, topics: [], events: [], preferences: {} });

export function decodeMemory(raw: string | null): { memory?: Memory; issue?: "corrupt" | "version" } {
  if (raw === null) return {};
  if (raw.length > MAX_STORAGE_BYTES || bytes(raw) > MAX_STORAGE_BYTES) return { issue: "corrupt" };
  try {
    const data: unknown = JSON.parse(raw);
    if (data && typeof data === "object" && "version" in data && data.version !== 1 && data.version !== 2) return { issue: "version" };
    const current = v2.safeParse(data);
    const old = current.success ? undefined : v1.safeParse(data);
    const memory = current.success ? current.data : old?.success
      ? { ...old.data, version: 2 as const, preferences: {} } : undefined;
    if (memory && new Set(memory.topics.map(({ label }) => topicKey(label))).size === memory.topics.length) return { memory };
  } catch {
    // Treat invalid JSON as unreadable, while keeping ordinary tutoring available.
  }
  return { issue: "corrupt" };
}

const open = (topic: Topic) => topic.misconceptions.some((item) => item.status === "open");
const difficult = (topic: Topic) => topic.outcomes.at(-1)?.outcome !== "correct" && topic.outcomes.length > 0;
export function revisionTopics(topics: Topic[], now: number) {
  return topics.filter((topic) => (topic.dueAt !== undefined &&
    (topic.dueAt <= now || topic.dueAt > now + 15 * DAY)))
    .sort((a, b) => Number(open(b)) - Number(open(a)) || Number(difficult(b)) - Number(difficult(a))
      || a.dueAt! - b.dueAt!);
}

function reschedule(topic: Topic, now: number, objectiveSuccess: boolean, struggling: boolean): Topic {
  const interval = struggling ? 1 : objectiveSuccess ? Math.min(14, topic.interval ? topic.interval * 2 : 3)
    : Math.max(1, topic.interval);
  return { ...topic, interval, dueAt: now + interval * DAY, reviewedAt: now };
}

export function finishReview(topic: Topic, now: number): Topic {
  return { ...reschedule(topic, now, false, open(topic) || difficult(topic)), activeAt: now, reviewSource: "explicit" };
}

export function recordEvent(memory: Memory, ticket: string, event: MemoryEvent, now: number): Memory {
  if (!memory.enabled || memory.generation !== ticket || memory.events.includes(event.id)) return memory;
  const key = topicKey(event.topic);
  const old = memory.topics.find((topic) => topicKey(topic.label) === key);
  let topic: Topic = { ...(old ?? { label: event.topic, misconceptions: [], outcomes: [], interval: 0 }), activeAt: now };
  if (event.objective) topic.objective = event.objective;
  if (event.demonstrated) topic.demonstrated = event.demonstrated;
  if (event.revisit) {
    topic.revisit = event.revisit;
    topic.dueAt = Math.min(topic.dueAt ?? now, now);
  }
  if (event.misconception) {
    const item = event.misconception;
    const match = (other: typeof item) => topicKey(other.concept) === topicKey(item.concept);
    if (item.status === "open" || topic.misconceptions.some(match)) {
      topic.misconceptions = [...topic.misconceptions.filter((other) => !match(other)), item].slice(-MAX_MISCONCEPTIONS);
      if (item.status === "open") topic.dueAt = Math.min(topic.dueAt ?? now, now);
    }
  }
  if (event.practice) {
    topic.outcomes = [...topic.outcomes, { ...event.practice, at: now }].slice(-MAX_OUTCOMES);
    topic = reschedule(topic, now, event.practice.method === "objective" && event.practice.outcome === "correct",
      open(topic) || event.practice.outcome !== "correct");
    topic.reviewSource = "practice";
  }
  const topics = [topic, ...memory.topics.filter((item) => topicKey(item.label) !== key)].slice(0, MAX_TOPICS);
  const next = { ...memory, topics, events: [...memory.events, event.id].slice(-MAX_EVENTS) };
  while (bytes(JSON.stringify(next)) > MAX_STORAGE_BYTES && topics.length > 1) topics.pop();
  return next;
}

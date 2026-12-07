import { z } from "zod";
import { outcomeSchema } from "@/lib/assessment/contract";

export const MAX_TOPICS = 24;
export const MAX_OUTCOMES = 4;
export const MAX_MISCONCEPTIONS = 3;
export const MAX_EVENTS = 96;
export const MAX_STORAGE_BYTES = 64 * 1024;
export const MAX_CONTEXT_BYTES = 1024;
export const DAY = 86_400_000;

export const bytes = (value: string) => new TextEncoder().encode(value).length;

// Accept concise, single-line labels and summaries. Reject common pasted code,
// links and credentials. This filter cannot recognize every sensitive phrase.
export const learningText = (limit: number) => z.string().trim().min(1).max(limit)
  .regex(/^[\p{L}\p{M}\p{N} .,!?'’()+#&/_–—-]+$/u)
  .refine((value) => !/https?\/|AIza[\w-]{20,}|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b(?:sk-|ghp_|github_pat_|AKIA)[\w-]{12,}|\b(?:password|api.key|secret|token)\s+/iu.test(value))
  .refine((value) => !/^(?:#!|(?:import|from|return|print|console\.log)\s*\()/iu.test(value));
export const topicLabel = learningText(80);
export const topicKey = (label: string) => `coding:${label.normalize("NFC").trim().replace(/ +/g, " ").toLowerCase()}`;
export function resumeMessage(label: string, preference?: z.infer<typeof preferences>) {
  if (preference?.language === "Hindi") return preference.hindiScript === "Latin"
    ? `Mujhe ${label} dohrana hai. Abhyas ka agla kadam bataiye.`
    : `मुझे ${label} दोहराना है। अभ्यास का अगला कदम बताइए।`;
  if (preference?.language === "Hinglish") return `${label} revise karna hai. Practice ka ek next step batao.`;
  return `Help me revisit ${label}. Give me a next step to practice.`;
}
const date = z.number().int().min(0).max(8.64e15);
export const preferences = z.strictObject({
  depth: z.enum(["simple", "advanced"]).optional(),
  style: z.enum(["analogy", "example", "socratic", "concept"]).optional(),
  check: z.literal("skip").optional(),
  hindiScript: z.enum(["Latin", "Devanagari"]).optional(),
  language: z.enum(["English", "Hindi", "Hinglish"]).optional(),
});
const observation = learningText(100);
const mistake = z.strictObject({
  concept: learningText(64), summary: observation,
  status: z.enum(["open", "demonstrated_correction", "withdrawn"]),
});
const practice = z.strictObject({
  concept: topicLabel, outcome: outcomeSchema, method: z.enum(["objective", "ai"]),
  difficulty: z.enum(["introductory", "intermediate", "advanced"]),
});
export const memoryEvent = z.strictObject({
  id: z.string().regex(/^[a-f0-9-]{32,64}$/u), topic: topicLabel,
  objective: observation.optional(), demonstrated: observation.optional(),
  misconception: mistake.optional(), revisit: observation.optional(),
  practice: practice.optional(),
});
export type MemoryEvent = z.infer<typeof memoryEvent>;
export const topicRecord = z.strictObject({
  label: topicLabel, activeAt: date,
  objective: observation.optional(), demonstrated: observation.optional(), revisit: observation.optional(),
  misconceptions: z.array(mistake).max(MAX_MISCONCEPTIONS),
  outcomes: z.array(practice.extend({ at: date })).max(MAX_OUTCOMES),
  dueAt: date.optional(), reviewedAt: date.optional(),
  reviewSource: z.enum(["explicit", "practice"]).optional(),
  interval: z.number().int().min(0).max(14),
});
export type Topic = z.infer<typeof topicRecord>;
export const memoryContext = z.strictObject({
  topic: topicLabel, objective: observation.optional(), preferences,
  difficulty: z.enum(["further_practice", "objective_success", "ai_feedback"]).optional(),
  openConcept: learningText(64).optional(),
  openObservation: observation.optional(),
}).refine((context) => bytes(JSON.stringify(context)) <= MAX_CONTEXT_BYTES);
export type MemoryContext = z.infer<typeof memoryContext>;

export function selectContext(topic: Topic, prefs: z.infer<typeof preferences>): MemoryContext {
  const last = topic.outcomes.at(-1);
  const open = topic.misconceptions.find((item) => item.status === "open");
  const selected: MemoryContext = {
    topic: topic.label, objective: topic.objective, preferences: prefs,
    openConcept: open?.concept, openObservation: open?.summary,
    difficulty: last && (last.outcome !== "correct" ? "further_practice"
      : last.method === "objective" ? "objective_success" : "ai_feedback"),
  };
  if (bytes(JSON.stringify(selected)) > MAX_CONTEXT_BYTES) delete selected.objective;
  if (bytes(JSON.stringify(selected)) > MAX_CONTEXT_BYTES) delete selected.openObservation;
  return selected;
}

import { createHash, randomUUID } from "node:crypto";
import { learningText, memoryEvent, topicLabel } from "@/lib/learning-memory/contract";
import type { LearningState } from "./state";
import type { AssessmentEvidence } from "../assessment";

function clean(value: string | undefined, limit: number, excluded: (string | undefined)[]) {
  const text = learningText(limit).safeParse(value).data;
  if (!text || excluded.some((origin) => origin && origin.includes(text.normalize("NFC").replace(/\s+/gu, " ").toLowerCase()))) return;
  return text;
}

export function discussionMemoryEvent(topic: string | undefined, update: {
  objective?: LearningState["objective"];
  familiarity?: LearningState["familiarity"];
  misconception?: LearningState["misconceptions"][number];
  revisit?: LearningState["revisit"];
} | undefined, message: string, code?: string) {
  const excluded = [message, code].map((input) => input?.normalize("NFC").replace(/\s+/gu, " ").toLowerCase());
  const labelText = topicLabel.safeParse(topic).data;
  const copiedTurn = labelText && excluded[0] === labelText.normalize("NFC").toLowerCase()
    && (labelText.split(/ +/u).length > 5 || /[!?]$/u.test(labelText));
  const summary = (observation: LearningState["objective"]) =>
    observation?.evidence.from === "message" ? clean(observation.summary, 100, excluded) : undefined;
  const mistake = update?.misconception;
  const label = mistake?.evidence.from === "message" ? learningText(64).safeParse(mistake.concept).data : undefined;
  const misunderstanding = label ? clean(mistake?.summary, 100, excluded) : undefined;
  return memoryEvent.safeParse({
    id: randomUUID(), topic: copiedTurn ? undefined : labelText,
    objective: summary(update?.objective),
    demonstrated: update?.familiarity?.level === "demonstrated_here" ? summary(update.familiarity) : undefined,
    revisit: summary(update?.revisit),
    misconception: mistake && label && misunderstanding
      ? { concept: label, summary: misunderstanding, status: mistake.status } : undefined,
  }).data;
}

export function practiceMemoryEvent(topic: string | undefined, assessment: string, index: number, evidence: Omit<AssessmentEvidence, "question">) {
  const id = createHash("sha256").update(`practice:${assessment}:${index}`).digest("hex");
  return memoryEvent.safeParse({ topic: topicLabel.safeParse(topic).data ?? evidence.concept, id, practice: evidence }).data;
}

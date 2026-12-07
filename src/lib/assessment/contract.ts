import { z } from "zod";

export const MAX_QUESTIONS = 3;
export const MAX_PLAN_BYTES = 16_384;
export const ASSESSMENT_TTL_MS = 15 * 60_000;
export const assessmentId = z.uuid({ version: "v4" });
const text = (max: number) => z.string().trim().min(1).max(max);
const choice = z.number().int().min(0).max(4);
export const answerSchema = z.union([
  choice, z.array(choice).min(1).max(5).refine((items) => new Set(items).size === items.length),
  z.boolean(), text(1_200),
]);

export const outcomeSchema = z.enum(["correct", "partial", "needs_practice"]);
export const evaluationSchema = z.strictObject({
  outcome: outcomeSchema, feedback: text(900), nextFocus: text(160).optional(),
});
const publicBase = {
  prompt: text(460),
  concept: text(90),
  difficulty: z.enum(["introductory", "intermediate", "advanced"]),
  source: text(800).optional(),
  diagram: z.unknown().optional(),
};
const options = z.array(text(160)).min(2).max(5);
const single = z.strictObject({ ...publicBase, type: z.literal("single"), options });
const multiple = z.strictObject({ ...publicBase, type: z.literal("multiple"), options });
const boolean = z.strictObject({ ...publicBase, type: z.literal("boolean") });
const short = z.strictObject({ ...publicBase, type: z.literal("short") });
export const questionSchema = z.discriminatedUnion("type", [single, multiple, boolean, short]);
const rationale = text(440);
export const privateQuestionSchema = z.discriminatedUnion("type", [
  single.extend({ key: choice, rationale }),
  multiple.extend({ key: z.array(choice).min(2).max(5), rationale }),
  boolean.extend({ key: z.boolean(), rationale }),
  short.extend({ rubric: text(440) }),
]);

export const assessmentViewSchema = z.strictObject({
  id: assessmentId, questionIndex: z.number().int().min(0).max(MAX_QUESTIONS - 1),
  total: z.number().int().min(1).max(MAX_QUESTIONS),
  expiresAt: z.number().int().nonnegative(),
  question: questionSchema,
  result: evaluationSchema.extend({ method: z.enum(["objective", "ai"]) }).optional(),
  summary: z.array(outcomeSchema).max(MAX_QUESTIONS).optional(),
});

export const assessmentActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("assess_answer"), session_id: assessmentId, assessment_id: assessmentId,
    question_index: z.number().int().min(0).max(MAX_QUESTIONS - 1), answer: answerSchema, remember: z.literal(true).optional() }),
  z.strictObject({ action: z.literal("assess_next"), session_id: assessmentId, assessment_id: assessmentId,
    question_index: z.number().int().min(0).max(MAX_QUESTIONS - 1) }),
  z.strictObject({ action: z.literal("assess_dismiss"), session_id: assessmentId, assessment_id: assessmentId }),
]);
export type AssessmentAction = z.infer<typeof assessmentActionSchema>;
export type PublicQuestion = z.infer<typeof questionSchema>;
export type PrivateQuestion = z.infer<typeof privateQuestionSchema>;
export type AssessmentAnswer = z.infer<typeof answerSchema>;
export type AssessmentView = z.infer<typeof assessmentViewSchema>;
export type AssessmentResult = NonNullable<AssessmentView["result"]>;

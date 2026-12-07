import type { Visualization } from "@/lib/visualizations/schema";
import { z } from "zod";
import { memoryContext, resumeMessage } from "@/lib/learning-memory/contract";
import { assessmentActionSchema, type AssessmentView } from "@/lib/assessment/contract";
import type { EducationalWalkthrough } from "@/lib/visualizations/walkthrough";
import { CODE_LANGUAGE_IDS } from "@/lib/shared/code-languages";

export const MAX_BODY_BYTES = 192 * 1024;
export const MAX_MESSAGE_CHARS = 12_000;
export const MAX_PROBLEM_CHARS = 12_000;
export const MAX_CODE_CHARS = 16_000;
const session_id = z.uuid({ version: "v4" });
const nonBlank = (max: number) =>
  z.string().max(max).refine((value) => value.trim().length > 0, "Must not be blank.");
const preset = z.literal("binary-search-31");

export const CodingTutorRequestSchema = z.union([
  z.strictObject({
    action: z.literal("discuss").default("discuss"),
    session_id,
    message: nonBlank(MAX_MESSAGE_CHARS),
    problem: nonBlank(MAX_PROBLEM_CHARS).optional(),
    preset: preset.optional(),
    code: nonBlank(MAX_CODE_CHARS).optional(),
    code_language: z.enum(CODE_LANGUAGE_IDS).optional(),
    walkthrough: z.literal(true).optional(),
    expect_active: z.literal(true).optional(),
    remember: z.literal(true).optional(),
    resume_memory: memoryContext.optional(),
  })
    .refine((request) => !(request.problem && request.preset), "Choose a problem or a preset.")
    .refine((request) => !request.resume_memory || (request.remember && !request.code && !request.problem &&
      !request.preset && !request.expect_active && (request.message === resumeMessage(request.resume_memory.topic) ||
        request.message === resumeMessage(request.resume_memory.topic, request.resume_memory.preferences))),
    "Saved context requires an explicit fresh-topic resume.")
    .refine((request) => !request.code_language || !!request.code, "A code language requires source code."),
  z.strictObject({ action: z.literal("get_solution"), session_id }),
  z.strictObject({ action: z.literal("reset"), session_id }),
  assessmentActionSchema,
]);

export const DiscussionOutputSchema = z.strictObject({
  feedback: nonBlank(3200),
  hint: nonBlank(1200).nullable(),
  snippet: nonBlank(400).nullable(),
});

export const MAX_TOPIC_CHARS = 160;

export const DiscussionProviderSchema = DiscussionOutputSchema.extend({
  disposition: z.enum(["on_topic", "off_topic", "switch_topic"]),
  topic: nonBlank(MAX_TOPIC_CHARS).nullable(),
});

export const SolutionOutputSchema = z.strictObject({
  approach: nonBlank(2400),
  source_code: nonBlank(10_000),
  explanation: z.array(nonBlank(1200)).min(1).max(12),
  dry_run: nonBlank(2400),
  time_complexity: nonBlank(800),
  space_complexity: nonBlank(800),
  edge_cases: z.array(nonBlank(600)).min(1).max(10),
});

export type CodingTutorSolution = z.infer<typeof SolutionOutputSchema>;

export type CodingTutorRequest = z.input<typeof CodingTutorRequestSchema>;
export type CodingTutorResponse =
  | ({ mode: "discussion"; assessment?: AssessmentView; visualization?: Visualization; walkthrough?: EducationalWalkthrough } & z.infer<typeof DiscussionOutputSchema>)
  | ({ mode: "solution"; visualization?: Visualization; walkthrough?: EducationalWalkthrough } & CodingTutorSolution)
  | { mode: "assessment"; assessment: AssessmentView | null }
  | { ok: true; reset: true };

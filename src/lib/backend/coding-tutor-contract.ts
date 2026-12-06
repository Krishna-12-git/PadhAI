import type { Visualization } from "@/lib/visualizations/schema";
import { z } from "zod";
import { TutorExecutionContextSchema } from "@/lib/shared/execution-contract";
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
    execution_context: TutorExecutionContextSchema.optional(),
    expect_active: z.literal(true).optional(),
  })
    .refine((request) => !(request.problem && request.preset), "Choose a problem or a preset.")
    .refine((request) => !request.code_language || !!request.code, "A code language requires source code.")
    .refine((request) => {
      const context = request.execution_context;
      if (!context) return true;
      const total = request.message.length + (context.stdout?.length ?? 0)
        + (context.stderr?.length ?? 0) + (context.diagnostics?.length ?? 0);
      return !!request.code && !!request.code_language && total <= MAX_MESSAGE_CHARS;
    }, "Execution diagnostics require source, language and a bounded discussion message."),
  z.strictObject({ action: z.literal("get_solution"), session_id }),
  z.strictObject({ action: z.literal("reset"), session_id }),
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
  | ({ mode: "discussion"; visualization?: Visualization } & z.infer<typeof DiscussionOutputSchema>)
  | ({ mode: "solution"; visualization?: Visualization } & CodingTutorSolution)
  | { ok: true; reset: true };

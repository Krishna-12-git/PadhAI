import { z } from "zod";
import { CODE_LANGUAGE_IDS } from "./code-languages";

export const MAX_EXECUTION_SOURCE = 16_000;
export const MAX_EXECUTION_INPUT = 8_000;
export const MAX_EXECUTION_OUTPUT = 12_000;

export const ExecutionRequestSchema = z.strictObject({
  run_id: z.uuid({ version: "v4" }),
  language: z.enum(CODE_LANGUAGE_IDS),
  source: z.string().max(MAX_EXECUTION_SOURCE).refine((text) => text.trim().length > 0),
  stdin: z.string().max(MAX_EXECUTION_INPUT),
});

export const ExecutionResultSchema = z.strictObject({
  status: z.enum(["success", "compilation_error", "runtime_error", "time_limit", "memory_limit", "output_limit"]),
  stdout: z.string().max(MAX_EXECUTION_OUTPUT).nullable(),
  stderr: z.string().max(MAX_EXECUTION_OUTPUT).nullable(),
  diagnostics: z.string().max(MAX_EXECUTION_OUTPUT).nullable(),
  exit_code: z.number().int().nullable(),
  time_seconds: z.number().finite().nonnegative().nullable(),
  memory_kb: z.number().finite().nonnegative().nullable(),
  truncated: z.boolean(),
});

export const ExecutionFailureSchema = z.strictObject({
  status: z.enum(["invalid_request", "provider_unavailable", "rate_limited", "execution_timeout", "duplicate"]),
  message: z.string().max(400),
});

export type ExecutionRequest = z.infer<typeof ExecutionRequestSchema>;
export type ExecutionResult = z.infer<typeof ExecutionResultSchema>;
export type ExecutionFailure = z.infer<typeof ExecutionFailureSchema>;

export const MAX_TUTOR_DIAGNOSTIC = 2_400;
export const TutorExecutionContextSchema = z.strictObject({
  status: ExecutionResultSchema.shape.status,
  stdout: z.string().max(MAX_TUTOR_DIAGNOSTIC).nullable(),
  stderr: z.string().max(MAX_TUTOR_DIAGNOSTIC).nullable(),
  diagnostics: z.string().max(MAX_TUTOR_DIAGNOSTIC).nullable(),
});
export type TutorExecutionContext = z.infer<typeof TutorExecutionContextSchema>;

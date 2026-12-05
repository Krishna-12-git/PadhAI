import { Type, type Schema } from "@google/genai";
import { z } from "zod";

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_HISTORY_TURNS = 10;
export const MAX_HISTORY_ITEM_LENGTH = 800;

export const TutorHistoryTurnSchema = z.object({
  role: z.enum(["student", "tutor"]),
  content: z.string().trim().min(1).max(MAX_HISTORY_ITEM_LENGTH),
});

export const TutorRequestSchema = z
  .object({
    action: z.enum(["submit", "reveal_solution", "reset"]).optional(),
    message: z
      .string()
      .max(MAX_MESSAGE_LENGTH, {
        message: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
      })
      .optional(),
    session_id: z.string().trim().min(1).max(128).optional(),
    history: z.array(TutorHistoryTurnSchema).max(MAX_HISTORY_TURNS).optional(),
  })
  .strict();

export const TutorStatusSchema = z.enum([
  "correct",
  "incorrect",
  "partial",
  "off_topic",
  "needs_clarification",
]);

export const TutorResponseSchema = z
  .object({
    status: TutorStatusSchema,
    feedback: z.string().trim().min(1).max(2000),
    misconception: z.string().trim().min(1).max(600).nullable(),
    hint: z.string().trim().min(1).max(1000).nullable(),
    hint_number: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    should_reveal_solution: z.boolean(),
  })
  .strict();

export const GEMINI_TUTOR_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    status: {
      type: Type.STRING,
      format: "enum",
      enum: [
        "correct",
        "incorrect",
        "partial",
        "off_topic",
        "needs_clarification",
      ],
      description: "Evaluation status of the student's message.",
    },
    feedback: {
      type: Type.STRING,
      description:
        "Clear, grounded, encouraging feedback specific to the student's reasoning.",
    },
    misconception: {
      type: Type.STRING,
      nullable: true,
      description:
        "Specific binary search misconception detected, or null if none.",
    },
    hint: {
      type: Type.STRING,
      nullable: true,
      description:
        "Progressive hint when status is incorrect or partial, otherwise null.",
    },
    hint_number: {
      type: Type.INTEGER,
      minimum: 0,
      maximum: 2,
      description: "Hint progression number: 0 (no hint), 1, or 2.",
    },
    should_reveal_solution: {
      type: Type.BOOLEAN,
      description:
        "True only after progressive hints 1 and 2 have already been exhausted.",
    },
  },
  required: [
    "status",
    "feedback",
    "misconception",
    "hint",
    "hint_number",
    "should_reveal_solution",
  ],
  propertyOrdering: [
    "status",
    "feedback",
    "misconception",
    "hint",
    "hint_number",
    "should_reveal_solution",
  ],
};

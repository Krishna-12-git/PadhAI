import { z } from "zod";

export const MAX_PLAN_BYTES = 8_192;
export const MAX_STEPS = 32;

const text = (length: number) => z.string().trim().min(1).max(length)
  .refine((value) => !/<(?:[!/]|[a-z][a-z0-9:-]*(?:[\s/>]))/i.test(value));
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,20}$/);
const index = z.number().int().min(0).max(31);
const value = z.union([z.number().finite().min(-1e9).max(1e9), text(36)]);
const scalar = z.number().finite().min(-1e9).max(1e9);
const values = z.array(value).max(16);
const coordinate = z.tuple([index, index]);
const common = {
  version: z.literal(1),
  title: text(90),
  description: text(300),
  locale: z.enum(["en", "hi", "hinglish"]).optional(),
};
const arrayOperation = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("visit"), at: index }),
  z.strictObject({ op: z.literal("compare"), a: index, b: index }),
  z.strictObject({ op: z.literal("swap"), a: index, b: index }),
  z.strictObject({ op: z.literal("range"), from: index, to: index }),
]);
const listOperation = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("insert"), at: index, id, value }),
  z.strictObject({ op: z.literal("delete"), at: index }),
  z.strictObject({ op: z.literal("reverse") }),
  z.strictObject({ op: z.literal("walk") }),
]);
const lineOperation = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("push"), value }),
  z.strictObject({ op: z.literal("pop") }),
  z.strictObject({ op: z.literal("enqueue"), value }),
  z.strictObject({ op: z.literal("dequeue") }),
]);

export const VisualizationPlanSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...common, type: z.literal("array"), values: values.min(1), operations: z.array(arrayOperation).max(24).optional() }),
  z.strictObject({
    ...common, type: z.literal("algorithm"), values: z.array(scalar).min(1).max(12),
    algorithm: z.enum(["bubble", "insertion", "selection", "linear", "binary"]), target: scalar.optional(),
  }),
  z.strictObject({
    ...common, type: z.literal("tree"), root: id,
    nodes: z.array(z.strictObject({ id, value, left: id.optional(), right: id.optional() })).min(1).max(12),
    ordering: z.enum(["binary", "bst"]),
    action: z.enum(["static", "inorder", "preorder", "postorder", "levelorder", "search", "insert"]),
    target: scalar.optional(),
  }),
  z.strictObject({
    ...common, type: z.literal("graph"),
    nodes: z.array(z.strictObject({ id, value })).min(1).max(12),
    edges: z.array(z.union([z.tuple([id, id]), z.tuple([id, id, scalar])])).max(24),
    directed: z.boolean(), action: z.enum(["static", "bfs", "dfs"]), start: id.optional(),
  }),
  z.strictObject({
    ...common, type: z.literal("list"), doubly: z.boolean(),
    nodes: z.array(z.strictObject({ id, value })).max(12),
    operations: z.array(listOperation).max(6).optional(),
  }),
  z.strictObject({
    ...common, type: z.literal("linear"), structure: z.enum(["stack", "queue"]),
    values, operations: z.array(lineOperation).max(16).optional(),
  }),
  z.strictObject({
    ...common, type: z.literal("recursion"),
    calls: z.array(z.strictObject({ id, parent: id.optional(), call: text(60), result: value.optional() })).min(1).max(12),
  }),
  z.strictObject({
    ...common, type: z.literal("dp"),
    rows: z.number().int().min(1).max(6), cols: z.number().int().min(1).max(8),
    initial: z.array(z.strictObject({ at: coordinate, value })).max(32).optional(),
    updates: z.array(z.strictObject({ at: coordinate, from: z.array(coordinate).max(5), value })).max(24),
  }),
]);

export type VisualizationPlan = z.infer<typeof VisualizationPlanSchema>;
export type Locale = NonNullable<VisualizationPlan["locale"]>;
export type Value = z.infer<typeof value>;
export type Visualization = { plan: VisualizationPlan; playback: "guided" | "worked" };

import { z } from "zod";
import { CODE_LANGUAGE_IDS } from "@/lib/shared/code-languages";
import { buildFrames, frameCaption, validateVisualization } from "./engine";
import { VisualizationPlanSchema, type Visualization } from "./schema";

export const WALKTHROUGH_MAX_BYTES = 24_576;
export const WALKTHROUGH_MAX_STEPS = 26;
const text = (limit: number) => z.string().max(limit).refine((value) => value.trim().length > 0);
const scalar = z.union([z.string().max(100), z.number().finite(), z.boolean(), z.null()]);
const variableSchema = z.strictObject({ name: text(40), value: scalar });
const stepSchema = z.strictObject({
  line: z.number().int().min(1).max(120),
  explanation: text(280),
  variables: z.array(variableSchema).max(8).optional(),
  call: text(60).optional(),
  returns: z.literal(true).optional(),
  condition: z.strictObject({ expression: text(100), result: z.boolean() }).optional(),
  iteration: z.number().int().min(1).max(10_000).optional(),
  structure: VisualizationPlanSchema.optional(),
  activeIndex: z.number().int().min(0).max(15).optional(),
  output: text(240).optional(),
});
const stepsSchema = z.array(stepSchema).min(1).max(WALKTHROUGH_MAX_STEPS);
const walkthroughSchema = z.strictObject({
  version: z.literal(1),
  origin: z.enum(["illustrative", "deterministic"]),
  playback: z.enum(["guided", "worked"]),
  source: text(8_000),
  language: z.enum(CODE_LANGUAGE_IDS).optional(),
  steps: stepsSchema,
});

export type EducationalWalkthrough = z.infer<typeof walkthroughSchema>;
type Step = z.infer<typeof stepSchema>;
type ShownStep = Step & { stack: string[]; changed: string[] };

function staticSnapshot(plan: NonNullable<Step["structure"]>) {
  if (plan.type === "tree" || plan.type === "graph") return plan.action === "static";
  if (plan.type === "array" || plan.type === "linear" || plan.type === "list") return !plan.operations?.length;
  return plan.type === "dp" && !plan.updates.length;
}

function prepareFrames(walkthrough: EducationalWalkthrough, lines: string[]): ShownStep[] | undefined {
  const stack: string[] = [];
  const frames: ShownStep[] = [];
  let prior = new Map<string, unknown>();
  for (const step of walkthrough.steps) {
    if (!lines[step.line - 1]?.trim() || (step.call && step.returns) || (step.returns && !stack.length)) return;
    if (step.call) stack.push(step.call);
    if (stack.length > 8) return;
    if (step.structure && (!staticSnapshot(step.structure) || !validateVisualization(step.structure, "worked"))) return;
    if (step.activeIndex !== undefined && (step.structure?.type !== "array" || step.activeIndex >= step.structure.values.length)) return;
    const variables = step.variables ?? [];
    const current = new Map(variables.map(({ name, value }) => [name, value]));
    if (current.size !== variables.length) return;
    const changed = step.call || step.returns || frames.at(-1)?.returns ? []
      : variables.filter(({ name, value }) => !prior.has(name) || prior.get(name) !== value).map(({ name }) => name);
    frames.push({ ...step, stack: [...stack], changed });
    prior = current;
    if (step.returns) stack.pop();
  }
  if (walkthrough.origin === "illustrative" && walkthrough.playback === "worked" && stack.length) return;
  return frames;
}

export function validateWalkthrough(value: unknown) {
  const parsed = walkthroughSchema.safeParse(value);
  if (!parsed.success || new TextEncoder().encode(JSON.stringify(parsed.data)).length > WALKTHROUGH_MAX_BYTES) return;
  const walkthrough = parsed.data;
  const lines = walkthrough.source.split(/\r\n?|\n/);
  if (lines.length > 120 || (walkthrough.playback === "guided" &&
    (walkthrough.steps.length > 2 || walkthrough.steps.some(({ output, returns }) => output || returns)))) return;
  const frames = prepareFrames(walkthrough, lines);
  if (frames) return { walkthrough, lines, frames };
}

const binaryReference = [
  "def binary_search(values, target):",
  "    low, high = 0, len(values) - 1",
  "    while low <= high:",
  "        mid = (low + high) // 2",
  "        if values[mid] == target:",
  "            return mid",
  "        if values[mid] < target:",
  "            low = mid + 1",
  "        else:",
  "            high = mid - 1",
  "    return -1",
].join("\n");

const linearReference = [
  "def linear_search(values, target):",
  "    for index, value in enumerate(values):",
  "        if value == target:",
  "            return index",
  "    return -1",
].join("\n");

export function searchWalkthrough(visualization: Visualization) {
  const { plan, playback } = visualization;
  if (plan.type !== "algorithm" || (plan.algorithm !== "binary" && plan.algorithm !== "linear") || plan.target === undefined) return;
  const binary = plan.algorithm === "binary";
  const frames = buildFrames(visualization);
  if (!frames) return;
  const target = plan.target;
  const locale = plan.locale === "hi" ? 1 : plan.locale === "hinglish" ? 2 : 0;
  const steps = frames.map((frame, index): Step => {
    const visit = frame.operation === "visit" ? frame : frames[index - 1];
    const range = visit?.range;
    const mid = visit?.operation === "visit" ? Number(visit.data) : undefined;
    const inspected = mid === undefined ? undefined : plan.values[mid];
    const variables = binary ? [{ name: "target", value: target }, ...(range ? [
      { name: "low", value: range[0] }, { name: "high", value: range[1] },
    ] : frame.operation === "initial" ? [{ name: "low", value: 0 }, { name: "high", value: plan.values.length - 1 }] : []),
    ...(mid === undefined || frame.operation === "missing" ? [] : [{ name: "mid", value: mid }])]
      : [{ name: "target", value: target }, ...(mid === undefined || frame.operation === "missing"
        ? [] : [{ name: "index", value: mid }, { name: "value", value: inspected ?? null }])];
    const structure = { version: 1, type: "array", title: plan.title, description: plan.description, values: plan.values } as const;
    if (frame.operation === "initial") return {
      line: 2, call: binary ? "binary_search(values, target)" : "linear_search(values, target)", structure, variables,
      explanation: (binary
        ? ["Set the initial bounds on the sorted input.", "क्रमबद्ध इनपुट की शुरुआती सीमाएँ तय करें।", "Sorted input ki initial bounds set karo."]
        : ["Start scanning from the first item.", "पहले तत्व से जाँच शुरू करें।", "Pehle item se check shuru karo."])[locale],
    };
    if (frame.operation === "visit") return {
      line: binary ? 5 : 3, variables, iteration: index, structure, activeIndex: mid,
      explanation: frameCaption(frame, plan.locale),
      condition: { expression: binary ? "values[mid] == target" : "value == target", result: inspected === target },
    };
    return {
      line: frame.operation === "found" ? (binary ? 6 : 4) : (binary ? 11 : 5), variables, returns: true, structure, activeIndex: frame.operation === "found" ? mid : undefined,
      explanation: frameCaption(frame, plan.locale),
      output: frame.operation === "found" ? String(mid) : "-1",
    };
  });
  return validateWalkthrough({ version: 1, origin: "deterministic", playback, source: binary ? binaryReference : linearReference, language: "python", steps })?.walkthrough;
}

export function illustrativeWalkthrough(raw: unknown, source: string, playback: EducationalWalkthrough["playback"], language?: EducationalWalkthrough["language"]) {
  const parsed = stepsSchema.safeParse(raw);
  if (!parsed.success) return;
  // Validate the submitted plan before trimming it, then remove future frames at the boundary.
  const complete = { version: 1, origin: "illustrative", playback: "worked", source, language, steps: parsed.data } as const;
  if (playback === "worked") return validateWalkthrough(complete)?.walkthrough;
  if (source.length > 8_000) return;
  const lines = source.split(/\r\n?|\n/);
  if (lines.length > 120 || !prepareFrames({ ...complete, playback: "guided" }, lines)) return;
  const steps = parsed.data.slice(0, Math.min(2, Math.max(1, parsed.data.length - 1)));
  const firstReturn = steps.findIndex((step) => step.returns);
  return validateWalkthrough({
    ...complete, playback, steps: (firstReturn === -1 ? steps : steps.slice(0, firstReturn))
      .map((step) => {
        const guidedStep = { ...step };
        delete guidedStep.output;
        return guidedStep;
      }),
  })?.walkthrough;
}

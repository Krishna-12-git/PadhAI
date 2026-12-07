import { z } from "zod";

export const MAX_LEARNING_STATE_BYTES = 5_120;
export const MAX_LEARNING_UPDATE_BYTES = 3_072;
const MAX_STRATEGIES = 4;
const MAX_MISCONCEPTIONS = 4;

export const TeachingStrategy = z.enum([
  "concept", "analogy", "example", "hint", "socratic", "correction", "visual",
  "dry_run", "code_review", "check", "advanced",
]);
type Strategy = z.infer<typeof TeachingStrategy>;
type Depth = "simple" | "advanced";
type Style = "analogy" | "example" | "socratic" | "concept";
type Preferences = { depth?: Depth; style?: Style; check?: "skip" };

const text = (max: number) => z.string().trim().min(1).max(max);
const evidence = z.strictObject({ from: z.enum(["message", "code"]), quote: z.string().min(6).max(120) });
const observation = z.strictObject({ summary: text(100), evidence });
const metadataSchema = z.strictObject({
  strategy: TeachingStrategy,
  objective: observation.optional(),
  familiarity: observation.extend({ level: z.enum(["emerging", "developing", "demonstrated_here"]) }).optional(),
  misconception: z.strictObject({
    concept: text(64), summary: text(140), status: z.enum(["open", "demonstrated_correction", "withdrawn"]), evidence,
  }).optional(),
  revisit: observation.optional(),
});
type Metadata = z.infer<typeof metadataSchema>;
type Observation = z.infer<typeof observation>;
type Misconception = NonNullable<Metadata["misconception"]>;

export type LearningState = {
  stated: Preferences;
  objective?: Observation;
  familiarity?: Metadata["familiarity"];
  misconceptions: Misconception[];
  revisit?: Observation;
  recentStrategies: Strategy[];
};

type TurnEvidence = { message: string; code?: string };

const resetPreferences = /^(?:please\s+)?(?:reset|clear|forget) my (?:learning|teaching|explanation) preferences[.!]?$/iu;
const uncertainty = /\b(?:still (?:confused|don.t understand|don.t get)|i (?:am|m|'m) confused|i don.t (?:understand|get)|that (?:didn.t|doesn.t) (?:help|make sense)|explain (?:it |this )?differently|samajh\s+nahi|samajh\s+nahin)\b|समझ नहीं/iu;
const assessmentCorrection = /^(?:please\s+)?(?:retract|correct|clear|forget) (?:your |the )?(?:learning inference|learner assessment|assessment of my understanding)[.!]?$/iu;
const requestLead = /^(?:(?:please|bhai)[, ]+)*(?:(?:can|could|would) you\s+)?(?:explain|describe|teach|show|use|give me|ask me|go deeper|please|i prefer|i want|i don.t want|for future replies|from now on|samjha[o]?|simple|seedha|advanced)\b|^(?:कृपया\s*)?(?:आसान|सरल|उदाहरण|गहराई|विस्तार)/iu;
const inCode = /^(?:```|~~~|["'“‘>])/u;

export function teachingGuidance(message: string | undefined, previous?: LearningState, sharedCode = false) {
  const text = message?.trim() ?? "";
  const statement = text.split(/\r?\n/, 1)[0].slice(0, 280);
  const direct = !inCode.test(statement) && requestLead.test(statement)
    && !/\b(?:don.t|do not|never|avoid|no)\b/iu.test(statement);
  const stated = resetPreferences.test(text) ? {} : { ...previous?.stated };
  let requested: Strategy | undefined;
  const simplify = direct && /\b(?:more simply|simpler|simple (?:words|language|terms)|simple (?:tareeke|tarike)|seedha|beginner.level)\b|सरल|आसान/iu.test(statement);
  const deepen = direct && /\b(?:in more depth|in depth|advanced (?:technical )?explanation|advanced level|more advanced|more technical|go deeper|detail mein)\b|गहराई|विस्तार/iu.test(statement);
  if (simplify !== deepen) stated.depth = simplify ? "simple" : "advanced";
  if (/^(?:please\s+)?(?:skip|no|i don.t want) (?:the |any )?(?:quizzes|questions|comprehension checks|understanding checks)[.!]?$/iu.test(statement)) {
    stated.check = "skip";
  } else if (/^(?:please\s+)?(?:quiz me|check my understanding|ask me (?:a|one) (?:question|practice question))\b/iu.test(statement)) {
    delete stated.check;
    requested = "check";
  }
  if (direct) {
    if (/\b(?:analogy|metaphor)\b|उपमा/iu.test(statement)) stated.style = requested = "analogy";
    else if (/\b(?:with (?:a |an |one )?(?:small |worked |real.world )?example|use an example|example se)\b|उदाहरण/iu.test(statement)) stated.style = requested = "example";
    else if (/\b(?:socratic|guiding questions)\b/iu.test(statement)) stated.style = requested = "socratic";
    else if (/\b(?:prefer direct explanations|use direct explanations|explain directly)\b/iu.test(statement)) stated.style = requested = "concept";
    if (/\b(?:give me (?:one |a )?hint|just a hint)\b/iu.test(statement)) requested = "hint";
  }
  if (/^(?:please\s+)?(?:visualize|draw)\b/iu.test(statement)) requested = "visual";
  const retry = !inCode.test(statement) && uncertainty.test(statement);
  const recent = previous?.recentStrategies ?? [];
  const alternatives: Strategy[] = ["example", "visual", "analogy", "concept"];
  const suggested = requested ?? (deepen && !simplify ? "advanced" : simplify && !deepen ? "concept" : retry
    ? alternatives.find((strategy) => !recent.includes(strategy)) ?? alternatives.find((strategy) => strategy !== recent.at(-1))
    : sharedCode ? "code_review" : undefined);
  return { stated, requested, suggested, retry, clearInference: assessmentCorrection.test(text) };
}

export function parseLearningUpdate(raw: unknown, current: TurnEvidence, secret: string): Metadata | undefined {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).length > MAX_LEARNING_UPDATE_BYTES ||
      (secret && raw.includes(secret))) return;
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return; }
  const result = metadataSchema.safeParse(input);
  if (!result.success || (secret && JSON.stringify(result.data).includes(secret))) return;
  const update = result.data;
  const grounded = (item: Observation | Misconception) => {
    const { from, quote } = item.evidence;
    return quote.trim().length >= 6 && (current[from]?.includes(quote) ?? false);
  };
  const questionOnly = /^(?:(?:please|bhai)[, ]+)*(?:what|why|how|when|where|which|is|are|can|could|does|do)\b[^.!?]*\?\s*$/iu.test(current.message.trim());
  const asserted = (item: Observation | Misconception) => grounded(item) &&
    (item.evidence.from === "code" || (!questionOnly && !/\?\s*$/u.test(item.evidence.quote)));
  return {
    strategy: update.strategy,
    objective: update.objective && grounded(update.objective) ? update.objective : undefined,
    familiarity: update.familiarity && asserted(update.familiarity) ? update.familiarity : undefined,
    misconception: update.misconception && asserted(update.misconception)
      && (update.misconception.status !== "withdrawn" || update.misconception.evidence.from === "message")
      ? update.misconception : undefined,
    revisit: update.revisit && grounded(update.revisit) ? update.revisit : undefined,
  };
}

export function advanceLearningState(previous: LearningState | undefined, current: TurnEvidence, update: Metadata | undefined, switched: boolean): LearningState {
  const guidance = teachingGuidance(current.message, previous, !!current.code);
  const prior = switched ? undefined : previous;
  let misconceptions = guidance.clearInference ? [] : [...(prior?.misconceptions ?? [])];
  const item = guidance.clearInference ? undefined : update?.misconception;
  if (item) {
    const key = item.concept.toLowerCase();
    const old = misconceptions.find((entry) => entry.concept.toLowerCase() === key);
    if (item.status === "open" || (old?.status === "open" && old.evidence.quote !== item.evidence.quote)) {
      misconceptions = misconceptions.filter((entry) => entry.concept.toLowerCase() !== key);
      if (item.status !== "withdrawn") misconceptions.push(item);
    }
  }
  const strategy = update?.strategy ?? guidance.requested ?? (!switched ? guidance.suggested : undefined);
  const recentStrategies = prior?.recentStrategies ?? [];
  const state: LearningState = {
    stated: guidance.stated,
    objective: update?.objective ?? prior?.objective,
    familiarity: guidance.clearInference ? undefined : update?.familiarity ?? prior?.familiarity,
    misconceptions: misconceptions.slice(-MAX_MISCONCEPTIONS),
    revisit: guidance.clearInference ? undefined : update?.revisit ?? prior?.revisit,
    recentStrategies: strategy ? [...recentStrategies, strategy].slice(-MAX_STRATEGIES) : recentStrategies,
  };
  // Escaping can expand short quoted strings. Enforce the serialized budget too.
  return new TextEncoder().encode(JSON.stringify(state)).length <= MAX_LEARNING_STATE_BYTES
    ? state : { stated: state.stated, misconceptions: [], recentStrategies: state.recentStrategies };
}

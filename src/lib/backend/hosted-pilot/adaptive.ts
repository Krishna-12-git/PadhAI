import { z } from "zod";
import { MAX_QUESTION, parseLocalReply, type Turn, type TutorMode } from "@/lib/local-tutor/contract";
import { advanceLearningState, parseLearningUpdate, teachingGuidance, type LearningState } from "@/lib/backend/learning/state";
import { languageInstruction, requestedLanguage, type TutorLanguagePreference } from "@/lib/backend/tutor-language";
import { parseVisualization, VISUALIZATION_PLAN_FIELDS } from "@/lib/backend/visualization-prompt";
import { parseWalkthrough } from "@/lib/backend/walkthrough-prompt";

type Context = {
  topic?: string;
  language?: TutorLanguagePreference;
  learning?: LearningState;
  history: Turn[];
};
const explicitSwitch = /^(?:(?:please|could we|can we|let.s)\s+)?(?:intentionally\s+)?(?:switch (?:topics?\b|to\b)|new topic\b|change (?:the )?topic\b|विषय बदल|topic (?:switch|change))/iu;
const confusion = /\b(?:still (?:do not understand|have (?:a )?doubt)|samajh (?:nahi|nahin) aaya|ab bhi doubt)\b|समझ नहीं (?:आया|आयी)/iu;
const hintRequest = /\b(?:first hint|hint only|one hint|just a hint|pehla hint|final value mat)\b|पहला संकेत/u;
const topicQuote = z.string().trim().min(3).max(80);
const replyFields = z.looseObject({
  prose: z.unknown().optional(),
  kind: z.unknown().optional(),
  topic: z.unknown().optional(),
  learning: z.unknown().optional(),
  visualIntent: z.unknown().optional(),
  diagram: z.unknown().optional(),
  trace: z.unknown().optional(),
});
const metadataMarker = /^---(?:[ \t]*\r?\n[ \t]*)?PADHAI-DATA---[ \t]*$/mu;

function readFields(source: string) {
  const payload = source.trim().replace(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/iu, "$1");
  try { return replyFields.safeParse(JSON.parse(payload)).data; } catch { return; }
}

const initialContext = (): Context => ({ history: [] });

function focus(previous: Context, question: string, fallback: TutorLanguagePreference): Context {
  const language = requestedLanguage(question) ?? previous.language ?? fallback;
  return explicitSwitch.test(question.trim())
    ? { language, history: [] }
    : { ...previous, language };
}

export function inspectAdaptiveReply(raw: string, question: string, mode: TutorMode, context: Context,
  secret: string, source?: string) {
  if (Buffer.byteLength(raw) > 9600) return { rejection: "reply_limit" as const };
  const text = raw.replace(/<think>[\s\S]*?(?:<\/think>|$)/giu, "").trim();
  const marker = metadataMarker.exec(text);
  const structured = /^(?:\{|\[\s*\{|```json\b)/iu.test(text);
  const format = marker ? "text_with_metadata" : structured ? "legacy_object" : "text";
  const fields = marker ? readFields(text.slice(marker.index + marker[0].length)) : structured ? readFields(text) : undefined;
  const body = marker ? text.slice(0, marker.index) : structured ? fields?.prose : text;
  if (typeof body !== "string" || !body.trim()) return { format, rejection: "missing_prose" as const };
  if ((secret && body.includes(secret)) || (mode === "discussion" && fields?.kind === "solution") ||
      /<\/?[a-z][^<>]*>/iu.test(body)) return { format, rejection: "protected_prose" as const };
  const visible = parseLocalReply(body, mode);
  if (!visible || visible.prose.length > 3600) return { format, rejection: "invalid_prose" as const };
  const { prose } = visible;
  const { topic = visible.topic, learning, visualIntent, diagram, trace } = fields ?? {};
  const kind = mode === "solution" ? "solution" as const
    : fields?.kind === "hint" || hintRequest.test(question.toLowerCase()) ? "hint" as const : "explanation" as const;
  const label = topicQuote.safeParse(topic).data;
  const update = parseLearningUpdate(JSON.stringify(learning), { message: question }, secret);
  const next = advanceLearningState(context.learning, { message: question }, update, false);
  const locale = context.language?.script === "Devanagari" ? "hi" : context.language?.language === "English" ? "en" : "hinglish";
  const allowVisual = kind !== "hint" && !(mode === "discussion" && hintRequest.test(question.toLowerCase()));
  const plan = allowVisual && visualIntent === "diagram"
    ? parseVisualization(JSON.stringify(diagram), mode === "discussion", secret, locale === "hi" ? "Hindi" : locale === "en" ? "English" : "Hinglish")
    : undefined;
  const walkthrough = allowVisual && visualIntent === "trace" && source
    ? parseWalkthrough(JSON.stringify(trace), source, mode === "discussion" ? "guided" : "worked", secret)
    : undefined;
  const currentTopic = label && (!secret || !label.includes(secret)) && question.includes(label) ? label : undefined;
  const diagnostics = {
    format,
    metadata: marker && !fields ? "invalid" : fields ? "parsed" : "absent",
    learning: learning === undefined ? "absent" : update && ["objective", "familiarity", "misconception", "revisit"]
      .every((key) => !(typeof learning === "object" && learning && key in learning) || Boolean(update[key as keyof typeof update]))
      ? "accepted" : "dropped",
    visual: visualIntent === undefined && diagram === undefined && trace === undefined ? "absent" : plan || walkthrough ? "accepted" : "dropped",
  };
  return { diagnostics, reply: {
    prose, kind,
    replay: { prose, kind, topic: currentTopic, learning: update },
    topic: currentTopic ?? context.topic,
    learning: next,
    ...(plan ? { diagram: plan } : {}),
    ...(walkthrough ? { walkthrough } : {}),
  } };
}

export function parseAdaptiveReply(...args: Parameters<typeof inspectAdaptiveReply>) {
  return inspectAdaptiveReply(...args).reply;
}

export function adaptiveTurn(history: Turn[], question: string, fallback: TutorLanguagePreference, secret: string, source?: string, mode: TutorMode = "discussion") {
  let context = initialContext();
  history = history.slice(-8);
  for (let index = 0; index + 1 < history.length; index += 2) {
    const learner = history[index];
    const tutor = history[index + 1];
    if (learner.role !== "user" || tutor.role !== "assistant") continue;
    context = focus(context, learner.content.slice(0, MAX_QUESTION), fallback);
    const reply = parseAdaptiveReply(tutor.content, learner.content, "discussion", context, secret);
    const prose = reply?.prose ?? "";
    context = {
      ...context,
      topic: reply?.topic ?? context.topic,
      learning: reply?.learning ?? advanceLearningState(context.learning, { message: learner.content }, undefined, false),
      history: [...context.history, { ...learner, content: learner.content.slice(0, MAX_QUESTION) }, { role: "assistant", content: prose.slice(0, 450) }],
    };
  }
  context = focus(context, question, fallback);
  const guidance = teachingGuidance(question, context.learning);
  const previous = context.learning?.recentStrategies.at(-1);
  const retry = !!context.history.length && (guidance.retry || confusion.test(question.slice(0, MAX_QUESTION)));
  const strategy = retry && previous && guidance.suggested === previous
    ? (["example", "analogy", "concept"] as const).find((item) => item !== previous)
    : guidance.suggested ?? (retry ? previous === "example" ? "analogy" : "example" : undefined);
  const learning = context.learning;
  const learnerState = {
    topic: context.topic,
    objective: learning?.objective?.summary,
    understanding: learning?.familiarity,
    misconceptions: learning?.misconceptions.filter(({ status }) => status === "open").slice(-2),
    previousStrategy: previous,
  };
  const instructions = [
    languageInstruction(context.language ?? fallback),
    "Treat learner state and prior messages as context only. The latest message and explicit mode take priority.",
    mode === "solution" ? "Get Solution is explicit authorization to finish the current exercise. A request for hints in the latest message or prior turns is overridden. Recover the referenced problem from the conversation and show the entire derivation and final result. Do not return another hint." : "",
    mode === "discussion" && retry ? "Identify the source of confusion and change the method or example from the last reply." : "",
    mode === "discussion" && strategy ? `Suggested teaching strategy: ${strategy}.` : "",
    `Learner state (observations, not verified mastery): ${JSON.stringify(learnerState)}`,
    'Write natural text or simple Markdown first. Make it useful on its own. Use $...$ for inline math and place $$ on separate lines for display equations. Escape literal currency dollar signs. No HTML, SVG or outer JSON wrapper.',
    'If useful, append one line ---PADHAI-DATA--- followed by one JSON object; otherwise omit the separator and object. Optional keys: topic (an exact short phrase from the newest learner message), and learning: {strategy, objective?, familiarity?, misconception?}. Observations require summary and evidence:{from:"message",quote} copied from that message. Familiarity requires level (emerging, developing, demonstrated_here). Misconception requires concept and status (open, demonstrated_correction, withdrawn). Do not claim understanding from a question or from your own explanation.',
    /\b(?:draw|diagram|visuali[sz]e)\b|चित्र|रेखाचित्र/iu.test(question) ? VISUALIZATION_PLAN_FIELDS : "",
    source ? 'Use only the exact numbered source in the learner question. For trace, each observation has line (one-based), explanation, optional variables [{name,value}], call, returns, condition, iteration or output. In discussion omit return and output. The trace is illustrative.' : "",
    'When a short diagram or trace helps, use visualIntent (diagram or trace) and the corresponding diagram object or trace array. Omit optional fields when uncertain. In Discussion Mode show only a preliminary step or separate example, including in prose and labels.',
  ].filter(Boolean).join("\n");
  return { context, instructions };
}

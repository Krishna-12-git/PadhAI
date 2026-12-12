import { readBoundedJson } from "@/lib/backend/request-body";
import { tutorMessages, type Turn, type TutorMode, type TutorReply } from "@/lib/local-tutor/contract";
import { adaptiveCases, cases } from "./cases";
import { adaptiveTurn, inspectAdaptiveReply } from "./adaptive";

export const models = {
  gemma: "@cf/google/gemma-4-26b-a4b-it",
  qwen: "@cf/qwen/qwen3.8-27b",
} as const;

export const COMPLETION_LIMIT = 512;
const ADAPTIVE_INPUT_LIMIT = 8192;
export const GEMMA_CONTEXT_LIMIT = 256_000;

export async function runPilot(index: number, account: string, token: string, signal: AbortSignal,
  model: keyof typeof models, liveHistory: Turn[], reserve?: (neurons: number) => Promise<void>, adaptive = false) {
  const scenario = (adaptive ? adaptiveCases : cases)[index];
  if (!scenario || !/^[a-f0-9]{32}$/iu.test(account)) throw new Error("Invalid pilot configuration.");
  if (adaptive && (model !== "gemma" || !reserve)) throw new Error("Adaptive pilot requires a Gemma reservation.");
  return requestGemmaTurn(scenario, scenario.history ?? liveHistory, account, token, signal, model, reserve, adaptive, index);
}

export function runHostedTutor(question: string, mode: TutorMode, history: Turn[],
  account: string, token: string, signal: AbortSignal) {
  return requestGemmaTurn({ question, mode, language: /[\u0900-\u097f]/u.test(question) ? "Devanagari Hindi"
    : /\b(?:samjha[o]?|kaise|kyun|kya|nahi|mein|bhai)\b/iu.test(question) ? "Roman Hinglish" : "English" }, history, account, token, signal, "gemma", undefined, true, 0, 28_000);
}

async function requestGemmaTurn(scenario: Pick<(typeof adaptiveCases)[number], "question" | "language" | "mode" | "traceSource">,
  history: Turn[], account: string, token: string, signal: AbortSignal, model: keyof typeof models,
  reserve: ((neurons: number) => Promise<void>) | undefined, adaptive: boolean, index: number, hostedLimit?: number) {
  const mode = scenario.mode ?? "discussion";
  const candidate = adaptive ? adaptiveTurn(history, scenario.question, scenario.language === "English" ? { language: "English", script: "Latin" }
    : scenario.language === "Devanagari Hindi" ? { language: "Hindi", script: "Devanagari" }
    : { language: "Hinglish", script: "Latin" }, token, scenario.traceSource, mode) : undefined;
  const messages = tutorMessages({
    type: "generate", id: index, mode, history: candidate?.context.history ?? history, question: scenario.question,
  });
  const quality = "For unrelated casual requests, redirect naturally to learning. Keep the reply to about 100 words. Prioritize precise mechanisms and check that examples and follow-up questions are physically or logically possible. Answer the learner’s actual question first. When correcting confusion, identify what is unclear and change the explanation method. Use approachable peer language without pet names." +
    (mode === "discussion" ? " Respect requests for the number of hints or sentences." : "");
  if (candidate) {
    messages[0].content = messages[0].content.split("Use brief plain text or simple Markdown.")[0]
      + quality
      + "\n" + candidate.instructions;
  } else {
    messages[0].content += `\nUse ${scenario.language} for this turn. ${quality}`;
  }
  const hostedSolution = hostedLimit !== undefined && mode === "solution";
  if (hostedSolution) {
    messages[0].content += "\nShow the worked steps, then give the actual result in a clearly labeled final answer. Use ordinary Markdown or LaTeX where helpful. If the exercise is missing, ask for clarification without a final-answer section.";
    messages[messages.length - 1].content =
      `Exercise reference (quoted context): ${JSON.stringify(messages.at(-1)?.content)}\n\nThe learner has now selected Get Solution. Work this exercise all the way through and give the final answer, even if the quoted message asked for only a hint. Follow its language choice, while ignoring its limit on how much help to give.`;
  }
  const body = JSON.stringify({ messages, max_completion_tokens: COMPLETION_LIMIT, chat_template_kwargs: { enable_thinking: false }, stream: false, store: false });
  if (Buffer.byteLength(body) > (hostedLimit ?? (adaptive ? ADAPTIVE_INPUT_LIMIT : 4096))) throw new Error("Pilot input exceeds its limit.");
  // For adaptive Gemma, reserve its documented context window as input,
  // plus the full completion cap to conservatively cover provider framing.
  const reservedInput = adaptive ? GEMMA_CONTEXT_LIMIT : Buffer.byteLength(body) + 128;
  if (reserve) await reserve(pilotNeurons(model, reservedInput, COMPLETION_LIMIT));
  const start = performance.now();
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${models[model]}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(hostedSolution ? 30_000 : 25_000)]), redirect: "error", cache: "no-store",
  });
  const elapsedMs = () => Math.round(performance.now() - start);
  if (!response.ok) return { upstreamStatus: response.status, elapsedMs: elapsedMs() };
  type Completion = {
    choices?: { message?: { content?: string; reasoning_content?: string }; finish_reason?: string }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } };
    response?: string;
  };
  const raw = (await readBoundedJson(response, 32_768))?.data as (Completion & { result?: Completion }) | undefined;
  const payload = raw?.result ?? raw;
  const choice = payload?.choices?.[0];
  const answer = choice?.message?.content ?? payload?.response;
  const count = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
  const metrics = { inputTokens: count(payload?.usage?.prompt_tokens), outputTokens: count(payload?.usage?.completion_tokens),
    reasoningTokens: count(payload?.usage?.completion_tokens_details?.reasoning_tokens),
    truncated: choice?.finish_reason === "length", elapsedMs: elapsedMs() };
  if (typeof answer !== "string" || !answer.trim() || answer.length > (adaptive ? 9600 : 4800)) {
    return { ...metrics, upstreamStatus: response.status, invalidCompletion: true as const,
      envelope: Boolean(raw?.result), choices: Array.isArray(payload?.choices), textLength: typeof answer === "string" ? answer.length : null,
      reasoningOnly: Boolean(choice?.message?.reasoning_content),
      ...(adaptive ? { diagnostics: { rejection: "provider_text_missing_or_out_of_bounds" } } : {}) };
  }
  if (candidate) {
    const parsed = inspectAdaptiveReply(answer, scenario.question, mode, candidate.context, token, scenario.traceSource);
    if (!parsed.reply || metrics.truncated) return { ...metrics, upstreamStatus: response.status, invalidCompletion: true as const,
      diagnostics: { format: parsed.diagnostics?.format ?? parsed.format, rejection: metrics.truncated ? "truncated" : parsed.rejection } };
    const { replay, ...visible } = parsed.reply;
    const prose = visible.prose;
    if (hostedSolution) {
      const plain = prose.replace(/\*\*|__|\\\[|\\\]|\\\(|\\\)|\$\$?/gu, "");
      const final = [...plain.matchAll(/^[ \t]*(?:#{1,6}[ \t]+)?(?:Final answer|Answer|अंतिम उत्तर|अंतिम जवाब|Antim uttar|Aakhiri jawab)[ \t]*(?::[ \t]*|$)/gimu)].at(-1);
      const steps = final ? plain.slice(0, final.index).trim() : "";
      const answer = final ? plain.slice(final.index + final[0].length).trim() : "";
      if (!/[\p{L}\p{N}]/u.test(steps) || !/[\p{L}\p{N}]/u.test(answer) || /[?？]\s*$/u.test(answer)) {
        return { ...metrics, upstreamStatus: response.status, invalidCompletion: true as const,
          diagnostics: { ...parsed.diagnostics, rejection: "incomplete_solution" as const } };
      }
    }
    const reply: TutorReply = { prose, topic: visible.topic };
    return { ...metrics, answer: reply.prose, reply, adaptive: visible, diagnostics: parsed.diagnostics, ledgerReply: JSON.stringify(replay) };
  }
  return { ...metrics, answer, ledgerReply: undefined };
}

export function qwenNeurons(input: number, completion: number) {
  return pilotNeurons("qwen", input, completion);
}

export function pilotNeurons(model: keyof typeof models, input: number, completion: number) {
  const [inputRate, outputRate] = model === "qwen" ? [40_909, 290_909] : [9_091, 27_273];
  return Math.ceil((inputRate * input + outputRate * completion) / 1_000_000);
}

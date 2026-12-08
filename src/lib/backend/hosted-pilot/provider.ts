import { readBoundedJson } from "@/lib/backend/request-body";
import { tutorMessages, type Turn } from "@/lib/local-tutor/contract";
import { cases } from "./cases";

export const models = {
  gemma: "@cf/google/gemma-4-26b-a4b-it",
  qwen: "@cf/qwen/qwen3.8-27b",
} as const;

export const COMPLETION_LIMIT = 512;

export async function runPilot(index: number, account: string, token: string, signal: AbortSignal,
  model: keyof typeof models, liveHistory: Turn[], reserve?: (neurons: number) => Promise<void>) {
  const scenario = cases[index];
  if (!scenario || !/^[a-f0-9]{32}$/iu.test(account)) throw new Error("Invalid pilot configuration.");
  const messages = tutorMessages({
    type: "generate", id: index, mode: scenario.mode ?? "discussion", history: scenario.history ?? liveHistory, question: scenario.question,
  });
  messages[0].content += `\nUse ${scenario.language} for this turn. For unrelated casual requests, redirect naturally to learning. Keep the reply to about 100 words.`;
  messages[0].content += " Prioritize precise mechanisms and check that examples and follow-up questions are physically or logically possible. Answer the learner’s actual question first unless they request a hint. When correcting confusion, identify what is unclear and change the explanation method. Use approachable peer language without pet names. Respect requests for the number of hints or sentences.";
  const body = JSON.stringify({ messages, max_completion_tokens: COMPLETION_LIMIT, chat_template_kwargs: { enable_thinking: false }, stream: false, store: false });
  if (Buffer.byteLength(body) > 4096) throw new Error("Pilot input exceeds its limit.");
  // Qwen uses byte-level tokenization. Reserve one token per serialized byte
  // plus a margin for the provider's chat-template tokens.
  if (reserve) await reserve(qwenNeurons(Buffer.byteLength(body) + 128, COMPLETION_LIMIT));
  const start = performance.now();
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${models[model]}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]), redirect: "error", cache: "no-store",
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
  if (typeof answer !== "string" || !answer.trim() || answer.length > 4800) {
    return { ...metrics, upstreamStatus: response.status, invalidCompletion: true as const,
      envelope: Boolean(raw?.result), choices: Array.isArray(payload?.choices), textLength: typeof answer === "string" ? answer.length : null,
      reasoningOnly: Boolean(choice?.message?.reasoning_content) };
  }
  return { ...metrics, answer };
}

export function qwenNeurons(input: number, completion: number) {
  return Math.ceil((40_909 * input + 290_909 * completion) / 1_000_000);
}

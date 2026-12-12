import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { localTutorEnabled, publicGeminiRegion } from "@/lib/backend/deployment-mode";
import { GeminiUpstreamError, generateTutorContent } from "@/lib/backend/gemini";
import { checkRateLimit } from "@/lib/backend/limits";
import { readBoundedJson } from "@/lib/backend/request-body";
import { jsonError, jsonOk } from "@/lib/backend/response";
import { asksCompleteAnswer, MAX_QUESTION, parseLocalReply, tutorMessages } from "@/lib/local-tutor/contract";

const inputSchema = z.strictObject({
  adultConsent: z.literal(true).optional(),
  accessCode: z.string().max(128).optional(),
  mode: z.enum(["discussion", "solution"]),
  question: z.string().trim().min(1).max(MAX_QUESTION),
  history: z.array(z.strictObject({
    role: z.enum(["user", "assistant"]),
    content: z.string().max(900),
  })).max(8),
});

export async function POST(request: Request) {
  const host = request.headers.get("host");
  const local = localTutorEnabled() && !!host && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(host);
  const publicRequest = publicGeminiRegion(request.headers);
  if ((!local && !publicRequest) || request.headers.get("origin") !== `${local ? "http" : "https"}://${host}`) {
    return jsonError("The Gemini tutor is unavailable here.", 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return jsonError("Expected JSON.", 415);
  const body = await readBoundedJson(request, 16_000).catch(() => undefined);
  if (body === null) return jsonError("The conversation is too long.", 413);
  const parsed = inputSchema.safeParse(body?.data);
  if (!parsed.success) return jsonError("Invalid conversation request.");
  const input = parsed.data;
  if (publicRequest && !input.adultConsent) return jsonError("Confirm adult eligibility and AI processing before chatting.", 403);
  if (input.mode === "discussion" && asksCompleteAnswer(input.question)) {
    return jsonError("Use Get Solution for a worked answer, or ask for a hint.");
  }

  if (publicRequest) {
    const ip = request.headers.get("x-vercel-forwarded-for") ?? "";
    if (!isIP(ip)) return jsonError("Unable to verify access.", 403);
    const key = createHash("sha256").update(ip).digest("hex");
    if (!checkRateLimit(`gemini:${key}`).allowed) return jsonError("Too many requests. Please try again later.", 429);
    const expected = process.env.PADHAI_GEMINI_ACCESS_HASH ?? "";
    const code = input.accessCode ?? "";
    if (!/^[a-f\d]{64}$/u.test(expected) || !/^[A-Za-z0-9_-]{32,128}$/u.test(code) ||
        !timingSafeEqual(Buffer.from(expected, "hex"), createHash("sha256").update(code).digest())) {
      return jsonError("An approved adult access code is required.", 403);
    }
  }
  const [system, ...conversation] = tutorMessages({ type: "generate", id: 0, ...input });
  try {
    const { rawText, finishReason } = await generateTutorContent(JSON.stringify(conversation), {
      systemInstruction: system.content + "\nTreat the turn array as dialogue. Answer its latest learner turn. Politely redirect unrelated casual chat to learning. Explain the actual mechanism plainly and warmly, like a patient older sibling. Avoid canned reassurances and distinguish real effects from details that depend on the setup.",
      responseMimeType: "text/plain",
      maxOutputTokens: 1024,
    }, request.signal, ...(publicRequest ? [request.headers] as const : []));
    const reply = rawText && parseLocalReply(rawText, input.mode);
    return reply && (!finishReason || finishReason === "STOP")
      ? jsonOk(reply)
      : jsonError("The tutor did not finish its reply.", 422);
  } catch (error) {
    return error instanceof GeminiUpstreamError && error.kind === "rate_limit"
      ? jsonError("The Gemini quota is temporarily exhausted.", 429)
      : jsonError("The Gemini tutor is temporarily unavailable.", 503);
  }
}

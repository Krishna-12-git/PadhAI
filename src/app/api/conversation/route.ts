import { z } from "zod";
import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { GeminiUpstreamError, generateTutorContent } from "@/lib/backend/gemini";
import { readBoundedJson } from "@/lib/backend/request-body";
import { jsonError, jsonOk } from "@/lib/backend/response";
import { asksCompleteAnswer, MAX_QUESTION, parseLocalReply, tutorMessages } from "@/lib/local-tutor/contract";

const inputSchema = z.strictObject({
  mode: z.enum(["discussion", "solution"]),
  question: z.string().trim().min(1).max(MAX_QUESTION),
  history: z.array(z.strictObject({
    role: z.enum(["user", "assistant"]),
    content: z.string().max(900),
  })).max(8),
});

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!localTutorEnabled() || !host || !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(host)
      || request.headers.get("origin") !== `http://${host}`) {
    return jsonError("The Gemini tutor is unavailable here.", 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return jsonError("Expected JSON.", 415);
  const body = await readBoundedJson(request, 16_000).catch(() => undefined);
  if (body === null) return jsonError("The conversation is too long.", 413);
  const parsed = inputSchema.safeParse(body?.data);
  if (!parsed.success) return jsonError("Invalid conversation request.");
  const input = parsed.data;
  if (input.mode === "discussion" && asksCompleteAnswer(input.question)) {
    return jsonError("Use Get Solution for a worked answer, or ask for a hint.");
  }

  const [system, ...conversation] = tutorMessages({ type: "generate", id: 0, ...input });
  try {
    const { rawText, finishReason } = await generateTutorContent(JSON.stringify(conversation), {
      systemInstruction: system.content + "\nTreat the turn array as dialogue. Answer its latest learner turn. Politely redirect unrelated casual chat to learning. Explain the actual mechanism plainly and warmly, like a patient older sibling. Avoid canned reassurances and distinguish real effects from details that depend on the setup.",
      responseMimeType: "text/plain",
      maxOutputTokens: 1024,
    }, request.signal);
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

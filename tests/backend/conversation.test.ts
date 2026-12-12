// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/conversation/route";
import { generateTutorContent } from "@/lib/backend/gemini";

vi.mock("@/lib/backend/gemini", () => ({
  generateTutorContent: vi.fn(),
  GeminiUpstreamError: class extends Error {},
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("accepts a same-origin local follow-up and keeps Gemini off Vercel", async () => {
  vi.stubEnv("PADHAI_DEPLOYMENT_MODE", "local-ai");
  for (const key of ["VERCEL", "VERCEL_ENV", "VERCEL_TARGET_ENV"]) vi.stubEnv(key, undefined);
  vi.mocked(generateTutorContent).mockResolvedValue({
    rawText: "Topic: Light dispersion\nViolet light refracts more because glass has a higher refractive index for violet.",
    finishReason: "STOP",
    geminiApiKey: "unused",
  });
  const request = () => new Request("http://localhost:3000/api/conversation", {
    method: "POST",
    headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", "content-type": "application/json" },
    body: JSON.stringify({
      mode: "discussion",
      question: "Why more?",
      history: [{ role: "user", content: "Why does violet light bend in a prism?" }],
    }),
  });
  expect((await POST(request())).status).toBe(200);
  expect(generateTutorContent).toHaveBeenCalledWith(expect.stringContaining("violet light bend in a prism"),
    expect.objectContaining({ responseMimeType: "text/plain" }), expect.any(AbortSignal));
  vi.stubEnv("VERCEL", "1");
  expect((await POST(request())).status).toBe(403);
  expect(generateTutorContent).toHaveBeenCalledTimes(1);
});

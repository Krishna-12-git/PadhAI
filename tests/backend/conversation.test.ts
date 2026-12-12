// @vitest-environment node
import { createHash } from "node:crypto";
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

it("requires production opt-in, India, and adult consent before hosted inference", async () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_TARGET_ENV", "production");
  vi.stubEnv("PADHAI_PUBLIC_GEMINI_ENABLED", "0");
  const code = "synthetic-approved-adult-fixture-code";
  vi.stubEnv("PADHAI_GEMINI_ACCESS_HASH", createHash("sha256").update(code).digest("hex"));
  const host = "padh-ai-ashen.vercel.app";
  const ask = (country: string, adultConsent?: boolean, origin = `https://${host}`, accessCode = code) => POST(new Request(
    `https://${host}/api/conversation`, {
      method: "POST",
      headers: { host, origin, "content-type": "application/json", "x-vercel-ip-country": country, "x-vercel-forwarded-for": "192.0.2.1" },
      body: JSON.stringify({ mode: "discussion", question: "Explain refraction.", history: [], adultConsent, accessCode }),
    },
  ));
  expect((await ask("IN", true)).status).toBe(403);
  vi.stubEnv("PADHAI_PUBLIC_GEMINI_ENABLED", "1");
  expect((await ask("GB", true)).status).toBe(403);
  expect((await ask("IN")).status).toBe(403);
  expect((await ask("IN", true, "https://other.example")).status).toBe(403);
  expect((await ask("IN", true, `https://${host}`, "incorrect")).status).toBe(403);
  expect(generateTutorContent).not.toHaveBeenCalled();
  vi.mocked(generateTutorContent).mockResolvedValue({ rawText: "Refraction is a change in direction when light crosses a boundary at an angle.", finishReason: "STOP", geminiApiKey: "unused" });
  expect((await ask("IN", true)).status).toBe(200);
  expect(generateTutorContent).toHaveBeenCalledTimes(1);
});

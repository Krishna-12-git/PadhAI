// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { localTutorEnabled } from "@/lib/backend/deployment-mode";
import { POST as legacy } from "@/app/api/tutor/route";
import { POST as v2 } from "@/app/api/tutor/v2/route";
import { GET as health } from "@/app/api/health/route";
import { generateTutorContent } from "@/lib/backend/gemini";

afterEach(() => vi.unstubAllEnvs());

it.each([
  {},
  { NODE_ENV: "development" },
  { NODE_ENV: "development", PADHAI_DEPLOYMENT_MODE: "restricted-ai" },
  { NODE_ENV: "production", PADHAI_DEPLOYMENT_MODE: "local-ai" },
  { NODE_ENV: "development", PADHAI_DEPLOYMENT_MODE: "local-ai", VERCEL_ENV: "preview" },
  { NODE_ENV: "development", PADHAI_DEPLOYMENT_MODE: "local-ai", VERCEL: "1" },
  { NODE_ENV: "development", PADHAI_DEPLOYMENT_MODE: "local-ai", VERCEL_TARGET_ENV: "custom" },
])("fails closed with %o", (env) => expect(localTutorEnabled(env)).toBe(false));

it("allows only explicit non-hosted local development", () => {
  expect(localTutorEnabled({ NODE_ENV: "development", PADHAI_DEPLOYMENT_MODE: "local-ai" })).toBe(true);
});

it("blocks both routes before body parsing or provider access, even with a key and spoofed local settings", async () => {
  vi.stubEnv("PADHAI_DEPLOYMENT_MODE", "local-ai");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("GEMINI_API_KEY", "fake-key-for-public-gate-test-only");
  const provider = vi.spyOn(globalThis, "fetch");
  for (const post of [legacy, v2]) {
    const request = new Request("https://preview.invalid/api?tutor=local-ai", {
      method: "POST", body: "invalid JSON", headers: { "x-padhai-deployment-mode": "local-ai" },
    });
    const response = await post(request);
    expect(response.status).toBe(403);
    expect(request.bodyUsed).toBe(false);
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  await expect(generateTutorContent("fixture prompt", {})).rejects.toMatchObject({ name: "GeminiNotConfiguredError" });
  const status = await (await health()).json();
  expect(status.gemini).toEqual({ configured: false, phase: "disabled" });
  expect(provider).not.toHaveBeenCalled();
});

it("caps even a lengthless legacy request before account or provider work", async () => {
  const provider = vi.spyOn(globalThis, "fetch");
  const response = await legacy(new Request("http://localhost/api/tutor", {
    method: "POST", body: JSON.stringify({ message: "x".repeat(65536) }),
  }));
  expect(response.status).toBe(413);
  expect(provider).not.toHaveBeenCalled();
});

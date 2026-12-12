// @vitest-environment node
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/lib/backend/hosted-beta/archived-route";
import { betaConfig, betaIdentity, redeemBetaInvite } from "@/lib/backend/hosted-beta/access";

const host = "preview.example.test";
const origin = "https://" + host;
const code = "synthetic-invite-has-no-real-access123";
const uid = createHash("sha256").update(code).digest("hex");
const quotaUrl = "https://quota.example.workers.dev";
const upstream = vi.fn<typeof fetch>();

beforeEach(() => {
  for (const [key, value] of Object.entries({
    VERCEL: "1", VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "preview", PADHAI_BETA_HOST: host,
    PADHAI_BETA_ENABLED: "1", PADHAI_BETA_COUNTRIES: "IN", PADHAI_BETA_INVITES: uid,
    PADHAI_BETA_SESSION_KEY: "s".repeat(40), PADHAI_BETA_QUOTA_SECRET: "q".repeat(40),
    PADHAI_BETA_QUOTA_URL: quotaUrl, CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_WORKERS_AI_TOKEN: "fixture-token",
  })) vi.stubEnv(key, value);
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
});

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function request(body: object, headers: Record<string, string> = {}) {
  return new NextRequest(origin + "/api/beta", { method: "POST", body: JSON.stringify(body),
    headers: { host, origin, "x-vercel-ip-country": "IN", "content-type": "application/json", ...headers } });
}

const chat = { action: "chat", question: "Explain gravity.", mode: "discussion", history: [] };
function authorizedRequest(body = chat) {
  const config = betaConfig(request(body).headers)!;
  const cookie = redeemBetaInvite(code, config)!;
  return request(body, { cookie: "__Host-padhai-beta=" + cookie });
}

it("rejects production, unapproved regions, wrong origins and unsigned requests without outbound calls", async () => {
  expect((await POST(request(chat))).status).toBe(403);
  expect((await POST(request({ action: "invite", code, consent: true }, { "x-vercel-ip-country": "US" }))).status).toBe(403);
  expect((await POST(request({ action: "invite", code, consent: true }, { origin: "https://different.example" }))).status).toBe(403);
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await POST(request({ action: "invite", code, consent: true }))).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});

it("issues a secure expiring cookie only for an invite with consent and checks revocation", async () => {
  expect((await POST(request({ action: "invite", code, consent: false }))).status).toBe(400);
  const response = await POST(request({ action: "invite", code, consent: true }));
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toMatch(/__Host-padhai-beta=.*Secure; HttpOnly; SameSite=strict/i);
  expect(response.headers.get("set-cookie")).not.toContain(code);
  const config = betaConfig(request(chat).headers)!;
  const session = redeemBetaInvite(code, config, Date.UTC(2026, 11, 8))!;
  expect(betaIdentity(session, config, Date.UTC(2026, 11, 8))).toBe(uid);
  expect(betaIdentity(session, { ...config, invites: [] }, Date.UTC(2026, 11, 8))).toBeUndefined();
  expect(betaIdentity(session, config, Date.UTC(2026, 11, 9))).toBeUndefined();
});

it("reserves shared quota before provider dispatch and settles only provider-reported usage", async () => {
  upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ result: { response: "Gravity attracts objects with mass.", usage: { prompt_tokens: 620, completion_tokens: 30 } } }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const response = await POST(authorizedRequest());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ prose: "Gravity attracts objects with mass." });
  const [reserve, model, settle] = upstream.mock.calls;
  expect(reserve[0]).toBe(quotaUrl);
  expect(JSON.parse(String(reserve[1]?.body))).toMatchObject({ action: "reserve", uid, reserve: 2342 });
  expect(String(model[0])).toContain("/ai/run/@cf/google/gemma-4-26b-a4b-it");
  expect(String(model[1]?.body)).toContain("Explain gravity.");
  expect(JSON.parse(String(settle[1]?.body))).toMatchObject({ action: "settle", used: 7 });
});

it("keeps memory local and fails closed when quota is denied or unavailable", async () => {
  expect((await POST(authorizedRequest({ ...chat, memory: "private" } as typeof chat))).status).toBe(400);
  upstream.mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect((await POST(authorizedRequest())).status).toBe(429);
  upstream.mockRejectedValueOnce(new Error("coordinator unavailable"));
  expect((await POST(authorizedRequest())).status).toBe(503);
  expect(upstream.mock.calls.map(([url]) => url)).toEqual([quotaUrl, quotaUrl]);
});

it("protects ordinary discussion and routes explicit worked solutions to solution mode", async () => {
  const question = "Give me the solution for 3x = 12.";
  expect((await POST(authorizedRequest({ ...chat, question }))).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ result: { response: "Divide by three.\nFinal answer: x = 4" } }));
  expect((await POST(authorizedRequest({ ...chat, mode: "solution", question }))).status).toBe(200);
  expect(String(upstream.mock.calls[1][1]?.body)).toContain("The learner clicked Get Solution");
  expect(upstream).toHaveBeenCalledTimes(2);
});

it("requires a production-specific opt-in and binds public join to Turnstile, region and rate identity", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_TARGET_ENV", "production");
  vi.stubEnv("PADHAI_TURNSTILE_SITE_KEY", "example-site-key");
  vi.stubEnv("PADHAI_TURNSTILE_SECRET", "private-turnstile-fixture");
  const withIp = { "x-vercel-forwarded-for": "203.0.113.24" };
  const join = { action: "join", challenge: "synthetic-challenge", consent: true };
  expect((await POST(request(join, withIp))).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
  vi.stubEnv("PADHAI_PUBLIC_BETA_ENABLED", "1");
  expect((await POST(request(join, withIp))).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
  vi.stubEnv("PADHAI_PUBLIC_PRIVACY_EMAIL", "privacy@example.test");
  expect((await POST(request(join))).status).toBe(403);
  upstream.mockResolvedValueOnce(Response.json({ success: true, hostname: "other.example", action: "join_beta" }));
  expect((await POST(request(join, withIp))).status).toBe(403);
  upstream.mockResolvedValueOnce(Response.json({ success: true, hostname: host, action: "join_beta" }));
  const accepted = await POST(request(join, withIp));
  expect(accepted.status).toBe(200);
  const cookie = accepted.headers.get("set-cookie")!.split(";")[0];
  expect((await POST(request(chat, { cookie, "x-vercel-forwarded-for": "203.0.113.25" }))).status).toBe(403);
  upstream.mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect((await POST(request(chat, { cookie, ...withIp }))).status).toBe(429);
  expect(upstream.mock.calls.map(([url]) => String(url))).toEqual([
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    quotaUrl,
  ]);
});

it("gives explicit solution authorization priority over a contextual hint request", async () => {
  const prose = "Subtract five to get $3x=21$, then divide by three.\n\n### **Final answer**\n\n$$x=7$$";
  upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ result: { response: prose } }));
  const question = "Why do I do that to both sides? Keep it at hint level.";
  const result = await POST(authorizedRequest({ ...chat, mode: "solution", question, history: [
    { role: "user", content: "For 3x + 5 = 26, give a hint." },
    { role: "assistant", content: "Undo addition first." },
  ] } as typeof chat));
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ prose });
  const { messages } = JSON.parse(String(upstream.mock.calls[1][1]?.body));
  expect(messages[0].content).toContain("A request for hints in the latest message or prior turns is overridden");
  expect(messages[0].content).not.toContain("Respect requests for the number of hints");
  expect(messages.at(-1).content).toContain("The learner has now selected Get Solution");
  expect(messages[1].content).toContain("3x + 5 = 26");
});

it.each([
  "What is the opposite of adding five?",
  "**Final answer:** $x=7$",
  "Subtract five, then divide by three.\n### Final answer\n$$",
  "Subtract five.\n**Final answer:** What value do you get?",
])("rejects incomplete worked solutions (%s)", async (response) => {
  upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ result: { response,
      usage: { prompt_tokens: 600, completion_tokens: 20 } } }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const result = await POST(authorizedRequest({ ...chat, mode: "solution" }));
  expect(result.status).toBe(422);
  expect(await result.json()).toEqual({ ok: false, error: "The tutor did not finish a worked answer. Try Get Solution again later." });
  expect(upstream).toHaveBeenCalledTimes(3);
});

it.each([["discussion", 25_000], ["solution", 30_000]] as const)(
  "bounds the %s provider deadline and logs safe timeout metadata without reconciling unknown usage",
  async (mode, deadline) => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    upstream.mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockRejectedValueOnce(new DOMException("private prompt or reply contents", "TimeoutError"));
    const response = await POST(authorizedRequest({ ...chat, mode }));
    expect(response.status).toBe(503);
    expect(timeout.mock.calls).toContainEqual([deadline]);
    expect(timeout.mock.calls).not.toContainEqual([deadline === 30_000 ? 25_000 : 30_000]);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledExactlyOnceWith("Hosted beta request failed", {
      stage: "provider", reason: "TimeoutError", elapsedMs: expect.any(Number),
    });
  },
);

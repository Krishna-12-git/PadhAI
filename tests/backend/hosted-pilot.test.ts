// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/pilot/route";

const operator = "synthetic-operator-test-value-123456";
const upstream = vi.fn<typeof fetch>();
let ledger: string;

beforeEach(async () => {
  ledger = await mkdtemp(join(tmpdir(), "padhai-pilot-test-"));
  vi.stubEnv("PADHAI_GEMMA_PILOT", "local");
  vi.stubEnv("PADHAI_PILOT_OPERATOR", operator);
  vi.stubEnv("PADHAI_PILOT_LEDGER_DIR", ledger);
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a".repeat(32));
  vi.stubEnv("CLOUDFLARE_WORKERS_AI_TOKEN", "synthetic-provider-token");
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(ledger, { recursive: true, force: true });
});

function request(body = '{"caseId":1}', auth = operator, origin = "http://127.0.0.1") {
  return new Request(origin + "/api/pilot", { method: "POST", body,
    headers: { authorization: "Bearer " + auth, "content-type": "application/json" } });
}

it("rejects hosted and unauthorized access before dispatch", async () => {
  expect((await POST(request(undefined, "wrong"))).status).toBe(403);
  expect((await POST(request(undefined, operator, "https://learn.example"))).status).toBe(403);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await POST(request())).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});

it("rejects malformed, oversized, out-of-range and extra data", async () => {
  for (const body of ['{"caseId":40}', '{"caseId":1,"memory":"private"}', '[]', '{']) {
    expect((await POST(request(body))).status).toBe(400);
  }
  expect((await POST(request(" ".repeat(200)))).status).toBe(413);
  expect(upstream).not.toHaveBeenCalled();
});

it("dispatches only fixed cases once and keeps credentials out of replies", async () => {
  upstream.mockResolvedValue(Response.json({ result: { response: "Synthetic answer", usage: { prompt_tokens: 10, completion_tokens: 5 } } }));
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const reply = await response.json();
  expect(reply).toMatchObject({ answer: "Synthetic answer", inputTokens: 10, outputTokens: 5 });
  expect(JSON.stringify(reply)).not.toContain("synthetic-provider-token");
  const [url, options] = upstream.mock.calls[0];
  expect(url).toMatch(/api\.cloudflare\.com\/.*\/ai\/run\/@cf\/google\/gemma-4-26b-a4b-it$/);
  expect(JSON.parse(String(options?.body))).toMatchObject({ stream: false, store: false, max_completion_tokens: 512,
    messages: [{ role: "system", content: expect.stringContaining("Discussion mode") }, { role: "user", content: expect.stringContaining("nested brackets") }] });
  expect((await POST(request())).status).toBe(429);
  expect(upstream).toHaveBeenCalledOnce();
});

it("handles provider failure without retry and prevents overlapping dispatch", async () => {
  const deferred = Promise.withResolvers<Response>();
  upstream.mockReturnValue(deferred.promise);
  const pending = POST(request());
  await vi.waitFor(() => expect(upstream).toHaveBeenCalledOnce());
  expect((await POST(request('{"caseId":2}'))).status).toBe(429);
  deferred.resolve(new Response(null, { status: 429 }));
  expect((await pending).status).toBe(429);
  expect((await POST(request())).status).toBe(429);
  expect(upstream).toHaveBeenCalledOnce();
});

it("uses the preceding live reply for the next synthetic turn", async () => {
  expect((await POST(request('{"caseId":32}'))).status).toBe(409);
  expect(upstream).not.toHaveBeenCalled();
  upstream.mockImplementation(async () => Response.json({ result: { response: "The sealed balloon contains the same gas." } }));
  expect((await POST(request('{"caseId":31}'))).status).toBe(200);
  expect((await POST(request('{"caseId":32}'))).status).toBe(200);
  const [, options] = upstream.mock.calls[1];
  expect(JSON.parse(String(options?.body)).messages.slice(1)).toEqual([
    { role: "user", content: "Why does an inflated balloon shrink in a freezer?" },
    { role: "assistant", content: "The sealed balloon contains the same gas." },
    { role: "user", content: "Does that mean some gas escaped?" },
  ]);
});

it("requires dated Qwen quota evidence and keeps the reservation on failed dispatch", async () => {
  const day = new Date().toISOString().slice(0, 10);
  vi.stubEnv("PADHAI_PILOT_MODEL", "qwen");
  expect((await POST(request())).status).toBe(403);
  vi.stubEnv("PADHAI_PILOT_QUOTA_DAY", day);
  vi.stubEnv("PADHAI_PILOT_ACCOUNT_NEURONS", "7700");
  upstream.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect((await POST(request())).status).toBe(502);
  expect((await POST(request('{"caseId":2}'))).status).toBe(429);
  expect(upstream).toHaveBeenCalledOnce();
});

it("reports provider reasoning tokens without returning reasoning text", async () => {
  vi.stubEnv("PADHAI_PILOT_MODEL", "qwen");
  vi.stubEnv("PADHAI_PILOT_QUOTA_DAY", new Date().toISOString().slice(0, 10));
  vi.stubEnv("PADHAI_PILOT_ACCOUNT_NEURONS", "452.2");
  upstream.mockResolvedValue(Response.json({ result: {
    choices: [{ message: { content: "Visible answer", reasoning_content: "Private reasoning" } }],
    usage: { prompt_tokens: 300, completion_tokens: 120, completion_tokens_details: { reasoning_tokens: 40 } },
  } }));
  const response = await POST(request());
  const payload = await response.json();
  expect(payload).toMatchObject({ answer: "Visible answer", outputTokens: 120, reasoningTokens: 40 });
  expect(JSON.stringify(payload)).not.toContain("Private reasoning");
});

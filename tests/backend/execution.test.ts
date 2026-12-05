// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/execute/route";
import { JUDGE0_RUNTIMES, Judge0Provider } from "@/lib/backend/execution/judge0";
import type { ExecutionRequest } from "@/lib/shared/execution-contract";

vi.mock("node:timers/promises", () => ({ setTimeout: async () => {} }));

const auth = "test-only-execution-secret";
const token = "dc897c59-ea63-488a-af10-b6a23708c39e";
const safeConfig = { enable_network: false, allow_enable_network: false };
const encode = (value: string) => Buffer.from(value).toString("base64");
const input = (): ExecutionRequest => ({ run_id: randomUUID(), language: "python", source: "print(input())", stdin: "hello\n" });
const request = (body: unknown, headers = {}) => new Request("https://padhai.test/api/execute", {
  method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
});

function mockProvider(result: object = { status_id: 3 }, config: object = safeConfig) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    const { pathname } = new URL(String(url));
    if (pathname === "/authenticate") return new Response(null, { status: new Headers(options?.headers).has("X-Auth-Token") ? 200 : 401 });
    if (pathname === "/config_info") return Response.json(config);
    if (pathname.startsWith("/languages/")) {
      return Response.json(Object.values(JUDGE0_RUNTIMES).find(({ id }) => pathname.endsWith(`/${id}`)));
    }
    if (options?.method === "POST") return Response.json({ token }, { status: 201 });
    return Response.json(result);
  });
}

describe("isolated execution", () => {
  let clock = Date.now();
  const provider = new Judge0Provider("https://runner.test", auth);
  const execute = (value = input()) => provider.execute(value, new AbortController().signal);

  beforeEach(() => {
    clock += 130_000;
    vi.spyOn(Date, "now").mockReturnValue(clock);
    vi.stubEnv("JUDGE0_URL", "https://runner.test");
    vi.stubEnv("JUDGE0_AUTH_TOKEN", auth);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("pins all five runtime IDs and sends only server-controlled limits", async () => {
    const fetch = mockProvider({ status_id: 3, stdout: encode(`hello\n${auth}`), time: "0.025", exit_code: 0 });
    for (const language of Object.keys(JUDGE0_RUNTIMES) as ExecutionRequest["language"][]) {
      const result = await execute({ ...input(), language });
      expect(result).toMatchObject({ status: "success", stdout: "hello\n[REDACTED]", time_seconds: 0.025, memory_kb: null });
      const submission = fetch.mock.calls.filter(([, options]) => options?.method === "POST").at(-1)!;
      expect(JSON.parse(String(submission[1]?.body))).toMatchObject({
        language_id: JUDGE0_RUNTIMES[language].id, source_code: encode(input().source), stdin: encode("hello\n"),
        cpu_time_limit: 3, wall_time_limit: 6, memory_limit: 256000, max_processes_and_or_threads: 32,
      });
      expect(submission[1]?.redirect).toBe("error");
    }
  });

  it.each([[5, "time_limit"], [6, "compilation_error"], [8, "output_limit"], [11, "runtime_error"]])(
    "normalizes genuine provider status %s", async (status_id, status) => {
      mockProvider({ status_id, stderr: encode("error\n"), compile_output: encode("diagnostic") });
      expect(await execute()).toMatchObject({ status, stderr: "error\n", diagnostics: "diagnostic" });
    }
  );

  it("caps output while preserving the actual program status", async () => {
    mockProvider({ status_id: 3, stdout: encode("x".repeat(18_000)).match(/.{1,60}/g)!.join("\n") + "\n" });
    expect(await execute()).toMatchObject({ status: "success", stdout: "x".repeat(12_000), truncated: true });
  });

  it("refuses an unsafe provider configuration without submitting source", async () => {
    const fetch = mockProvider({ status_id: 3 }, { ...safeConfig, allow_enable_network: true });
    await expect(execute()).rejects.toMatchObject({ status: "provider_unavailable" });
    expect(fetch.mock.calls.some(([url]) => new URL(String(url)).pathname === "/submissions")).toBe(false);
  });

  it.each([401, 403, 429, 503])("handles upstream HTTP %s without exposing its response", async (code) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(auth, { status: code }));
    const response = await POST(request(input()));
    expect(response.status).toBe(code === 429 ? 429 : 502);
    expect(await response.text()).not.toContain(auth);
  });

  it.each([{ status_id: 13 }, { status_id: "3" }, { status_id: 3, stdout: "<invalid>" }])(
    "rejects malformed or internal provider results", async (value) => {
      mockProvider(value);
      expect((await POST(request(input()))).status).toBe(502);
    }
  );

  it("bounds polling without replaying the submission", async () => {
    const fetch = mockProvider({ status_id: 2 });
    const terminal = execute().catch((error) => error);
    expect(await terminal).toMatchObject({ status: "execution_timeout" });
    expect(fetch.mock.calls.filter(([url]) => new URL(String(url)).pathname === "/submissions")).toHaveLength(1);
    expect(fetch.mock.calls.filter(([url]) => String(url).includes("/submissions/"))).toHaveLength(15);
  });

  it("strictly validates body, input, source, origin and unexpected fields", async () => {
    const fetch = mockProvider();
    for (const invalid of [{ flags: "-O3" }, { language: "bash" }, { stdin: "x".repeat(8001) }, { source: "x".repeat(16001) }]) {
      expect((await POST(request({ ...input(), ...invalid }))).status).toBe(400);
    }
    expect((await POST(request({ ...input(), source: "x".repeat(165_000) }))).status).toBe(413);
    expect((await POST(request(input(), { Origin: "https://external.test" }))).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("accepts the real browser Host when Next normalizes the local Request URL", async () => {
    mockProvider();
    const local = new Request("http://localhost:4323/api/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json", Host: "127.0.0.1:4323", Origin: "http://127.0.0.1:4323" },
      body: JSON.stringify(input()),
    });
    expect((await POST(local)).status).toBe(200);
  });

  it("rejects a provider that accepts unauthenticated access without sending source", async () => {
    const fetch = mockProvider();
    const fixture = fetch.getMockImplementation()!;
    fetch.mockImplementation((url, options) => String(url).endsWith("/authenticate")
      ? Promise.resolve(new Response(null, { status: 200 })) : fixture(url, options));
    expect((await POST(request(input()))).status).toBe(502);
    expect(fetch.mock.calls.some(([url]) => new URL(String(url)).pathname === "/submissions")).toBe(false);
  });

  it("keeps an ambiguous submission protected from a new ID for the same snapshot", async () => {
    const fetch = mockProvider();
    const fixture = fetch.getMockImplementation()!;
    fetch.mockImplementation((url, options) => new URL(String(url)).pathname === "/submissions"
      ? Promise.reject(new Error("Lost response")) : fixture(url, options));
    expect((await POST(request(input()))).status).toBe(502);
    expect((await POST(request(input()))).status).toBe(409);
    expect(fetch.mock.calls.filter(([url]) => new URL(String(url)).pathname === "/submissions")).toHaveLength(1);
  });

  it("aborts an interrupted request body before contacting the worker", async () => {
    const fetch = mockProvider();
    const abort = new AbortController();
    const request = new Request("https://padhai.test/api/execute", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal,
      body: new ReadableStream({ start() {} }), duplex: "half",
    } as RequestInit & { duplex: "half" });
    const result = POST(request);
    abort.abort();
    expect((await result).status).toBe(408);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails closed without configuration or for a public demo origin", async () => {
    const fetch = mockProvider();
    vi.stubEnv("JUDGE0_AUTH_TOKEN", "");
    expect((await POST(request(input()))).status).toBe(503);
    vi.stubEnv("JUDGE0_AUTH_TOKEN", auth);
    vi.stubEnv("JUDGE0_URL", "https://ce.judge0.com");
    expect((await POST(request(input()))).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("deduplicates requests and identical in-flight snapshots and bounds concurrent work", async () => {
    const pending: Array<(response: Response) => void> = [];
    const fetch = mockProvider();
    const preflight = fetch.getMockImplementation()!;
    fetch.mockImplementation((url, options) => String(url).includes("/submissions/")
      ? new Promise((resolve) => { pending.push(resolve); }) : preflight(url, options));
    const firstInput = input();
    const first = POST(request(firstInput));
    const second = POST(request({ ...input(), stdin: "second" }));
    const third = POST(request({ ...input(), stdin: "third" }));
    await vi.waitFor(() => expect(pending).toHaveLength(3));
    expect((await POST(request({ ...firstInput, run_id: randomUUID() }))).status).toBe(409);
    expect((await POST(request({ ...input(), stdin: "fourth" }))).status).toBe(429);
    pending.forEach((resolve) => resolve(Response.json({ status_id: 3 })));
    expect((await Promise.all([first, second, third])).map((response) => response.status)).toEqual([200, 200, 200]);
    expect((await POST(request(firstInput))).status).toBe(409);
  });

  it("rate limits repeat execution after completed jobs", async () => {
    mockProvider();
    for (let index = 0; index < 5; index++) expect((await POST(request(input()))).status).toBe(200);
    const response = await POST(request(input()));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
  });
});

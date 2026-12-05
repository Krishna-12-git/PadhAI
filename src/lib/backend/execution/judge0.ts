import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { MAX_EXECUTION_OUTPUT, type ExecutionRequest, type ExecutionResult } from "@/lib/shared/execution-contract";
import { boundedJson, ExecutionError, type ExecutionProvider } from "./provider";

export const JUDGE0_RUNTIMES = {
  c: { id: 103, name: "C (GCC 14.1.0)" },
  cpp: { id: 105, name: "C++ (GCC 14.1.0)" },
  java: { id: 91, name: "Java (JDK 17.0.6)" },
  python: { id: 113, name: "Python (3.14.0)" },
  javascript: { id: 102, name: "JavaScript (Node.js 22.08.0)" },
} as const;

const fields = "status_id,stdout,stderr,compile_output,exit_code,time,memory";
// Judge0 CE uses Ruby Base64.encode64, which wraps encoded output with newlines.
const base64 = z.string().transform((value) => value.replace(/[\r\n]/g, "")).refine((value) =>
  value.length % 4 === 0 && !/[^A-Za-z0-9+/]/.test(value.replace(/={1,2}$/, ""))
).nullable().optional();
const resultSchema = z.object({
  status_id: z.number().int(),
  stdout: base64,
  stderr: base64,
  compile_output: base64,
  exit_code: z.number().int().nullable().optional(),
  time: z.union([z.number().finite().nonnegative(), z.string().regex(/^\d+(?:\.\d+)?$/)]).nullable().optional(),
  memory: z.number().finite().nonnegative().nullable().optional(),
});
const statuses: Record<number, ExecutionResult["status"]> = {
  3: "success", 5: "time_limit", 6: "compilation_error", 7: "runtime_error",
  8: "output_limit", 9: "runtime_error", 10: "runtime_error", 11: "runtime_error", 12: "runtime_error",
};

const unavailable = () => new ExecutionError("provider_unavailable", 502, "The execution service is unavailable.");

export class Judge0Provider implements ExecutionProvider {
  constructor(private readonly origin: string, private readonly token: string) {}

  private async read(path: string, signal: AbortSignal, body?: object): Promise<unknown> {
    const response = await fetch(this.origin + path, {
      method: body ? "POST" : "GET",
      headers: { "X-Auth-Token": this.token, "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal, redirect: "error", cache: "no-store",
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 429) throw new ExecutionError("rate_limited", 429, "The execution service is busy. Try again shortly.", 30);
      throw unavailable();
    }
    return boundedJson(response.body, 1_048_576);
  }

  private async requireAuthentication(signal: AbortSignal) {
    const probe = (authenticated: boolean) => fetch(this.origin + "/authenticate", {
      method: "POST",
      headers: authenticated ? { "X-Auth-Token": this.token } : undefined,
      signal, redirect: "error", cache: "no-store",
    });
    const anonymous = await probe(false);
    void anonymous.body?.cancel().catch(() => {});
    if (anonymous.status !== 401) throw unavailable();

    const authenticated = await probe(true);
    void authenticated.body?.cancel().catch(() => {});
    if (authenticated.status !== 200) throw unavailable();
  }

  async execute(request: ExecutionRequest, signal: AbortSignal, onSubmission?: () => void): Promise<ExecutionResult> {
    const runtime = JUDGE0_RUNTIMES[request.language];
    const [rawConfig, rawLanguage] = await Promise.all([
      this.read("/config_info", signal),
      this.read(`/languages/${runtime.id}`, signal),
      this.requireAuthentication(signal),
    ]);
    if (!z.object({
      enable_network: z.literal(false),
      allow_enable_network: z.literal(false),
    }).safeParse(rawConfig).success || !z.object({
      id: z.literal(runtime.id), name: z.literal(runtime.name), is_archived: z.literal(false).optional(),
    }).safeParse(rawLanguage).success) throw unavailable();

    // A POST can have been accepted even if its response was lost. Never replay it.
    signal.throwIfAborted();
    onSubmission?.();
    const submission = z.object({ token: z.uuid() }).safeParse(await this.read(
      "/submissions?base64_encoded=true&wait=false",
      signal,
      {
        language_id: runtime.id,
        source_code: Buffer.from(request.source).toString("base64"),
        stdin: Buffer.from(request.stdin).toString("base64"),
        cpu_time_limit: 3, cpu_extra_time: 0, wall_time_limit: 6,
        memory_limit: 256000, stack_limit: 64000, max_processes_and_or_threads: 32,
        enable_per_process_and_thread_time_limit: false,
        enable_per_process_and_thread_memory_limit: false,
        max_file_size: 128, number_of_runs: 1, redirect_stderr_to_stdout: false,
      },
    ));
    if (!submission.success) throw unavailable();

    for (let poll = 0; poll < 15; poll++) {
      if (poll) await sleep(1_000, undefined, { signal });
      const parsed = resultSchema.safeParse(await this.read(
        `/submissions/${submission.data.token}?base64_encoded=true&fields=${fields}`, signal,
      ));
      if (!parsed.success) throw unavailable();
      const value = parsed.data;
      if (value.status_id === 1 || value.status_id === 2) continue;
      const status = statuses[value.status_id];
      if (!status) throw unavailable();
      let truncated = false;
      const decode = (encoded: string | null | undefined) => {
        if (encoded == null) return null;
        const secrets = [this.token, process.env.GEMINI_API_KEY?.trim()].filter(
          (secret): secret is string => !!secret && secret.length >= 8
        );
        const text = secrets.reduce((output, secret) => output.split(secret).join("[REDACTED]"),
          Buffer.from(encoded, "base64").toString("utf8"));
        truncated ||= text.length > MAX_EXECUTION_OUTPUT;
        return text.slice(0, MAX_EXECUTION_OUTPUT);
      };
      const stdout = decode(value.stdout);
      const stderr = decode(value.stderr);
      const diagnostics = decode(value.compile_output);
      const time = value.time == null ? null : Number(value.time);
      return {
        status, stdout, stderr, diagnostics, truncated,
        exit_code: value.exit_code ?? null,
        time_seconds: time !== null && Number.isFinite(time) ? time : null,
        memory_kb: value.memory ?? null,
      };
    }
    throw new ExecutionError("execution_timeout", 504, "Stopped waiting for the execution service. The remote job may still be running.");
  }
}

export function configuredExecutionProvider(): ExecutionProvider | null {
  const endpoint = process.env.JUDGE0_URL?.trim();
  const token = process.env.JUDGE0_AUTH_TOKEN?.trim();
  if (!endpoint || !token || !/^[\x21-\x7e]{16,256}$/.test(token)) return null;
  try {
    const url = new URL(endpoint);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && loopback && url.protocol === "http:")) return null;
    if (["ce.judge0.com", "judge0-ce.p.rapidapi.com", "api.judge0.com"].includes(url.hostname)) return null;
    return new Judge0Provider(url.origin, token);
  } catch {
    return null;
  }
}

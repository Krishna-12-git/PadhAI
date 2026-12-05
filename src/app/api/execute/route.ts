import { createHash } from "node:crypto";
import { ExecutionRequestSchema } from "@/lib/shared/execution-contract";
import { configuredExecutionProvider } from "@/lib/backend/execution/judge0";
import { boundedJson, ExecutionError } from "@/lib/backend/execution/provider";
import { jsonOk } from "@/lib/backend/response";

export const runtime = "nodejs";
export const maxDuration = 25;

const BODY_BYTES = 160 * 1024;
const WINDOW_MS = 60_000;
const DEDUPE_MS = 120_000;
const GLOBAL_PER_MINUTE = 20;
const CLIENT_PER_MINUTE = 5;
const MAX_CONCURRENT = 3;

const runs = new Map<string, number>();
const active = new Set<string>();
const uncertain = new Map<string, number>();
let arrivals: { time: number; client: string }[] = [];

function failure(error: ExecutionError) {
  const response = jsonOk({ status: error.status, message: error.message }, error.httpStatus);
  response.headers.set("Cache-Control", "no-store");
  if (error.retryAfter) response.headers.set("Retry-After", String(error.retryAfter));
  return response;
}

export async function POST(request: Request) {
  // Reject cross-origin browser submissions before allocating any work.
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host");
  // Next's local listener can normalize the Request URL to localhost while the browser
  // sends 127.0.0.1. The incoming Host identifies the browser request's actual target.
  const requestOrigin = host ? `${url.protocol}//${host}` : url.origin;
  if (origin && origin !== requestOrigin) {
    return failure(new ExecutionError("invalid_request", 403, "Cross-origin execution requests are not allowed."));
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return failure(new ExecutionError("invalid_request", 415, "Execution requests must be JSON."));
  }

  const uploadDeadline = AbortSignal.any([request.signal, AbortSignal.timeout(4_000)]);
  let raw: unknown;
  try {
    if (Number(request.headers.get("content-length")) > BODY_BYTES) throw new RangeError();
    raw = await boundedJson(request.body, BODY_BYTES, uploadDeadline);
  } catch (error) {
    if (uploadDeadline.aborted) return failure(new ExecutionError("invalid_request", 408, "The execution request upload timed out or disconnected."));
    return failure(new ExecutionError("invalid_request", error instanceof RangeError ? 413 : 400, "Invalid or oversized execution request."));
  }
  const parsed = ExecutionRequestSchema.safeParse(raw);
  if (!parsed.success) return failure(new ExecutionError("invalid_request", 400, "Check the language, source, and input size."));

  const provider = configuredExecutionProvider();
  if (!provider) return failure(new ExecutionError("provider_unavailable", 503, "Code execution is not configured for this PadhAI instance."));

  const now = Date.now();
  arrivals = arrivals.filter(({ time }) => time + WINDOW_MS > now);
  for (const [id, expiration] of runs) if (expiration <= now) runs.delete(id);
  for (const [key, expiration] of uncertain) if (expiration <= now) uncertain.delete(key);
  const client = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.slice(0, 80) ?? "unknown"
    : "shared";
  const { run_id, language, source, stdin } = parsed.data;
  const fingerprint = createHash("sha256").update(JSON.stringify([client, language, source, stdin])).digest("hex");
  if (runs.has(run_id) || active.has(fingerprint)) {
    return failure(new ExecutionError("duplicate", 409, "This run was already submitted or is still pending."));
  }
  if (uncertain.has(fingerprint)) {
    return failure(new ExecutionError("duplicate", 409, "An earlier matching run may still have been accepted. Wait two minutes before retrying."));
  }
  if (active.size >= MAX_CONCURRENT || arrivals.length >= GLOBAL_PER_MINUTE ||
    arrivals.filter((entry) => entry.client === client).length >= CLIENT_PER_MINUTE) {
    return failure(new ExecutionError("rate_limited", 429, "Execution capacity is busy. Try again shortly.", 30));
  }

  runs.set(run_id, now + DEDUPE_MS);
  active.add(fingerprint);
  arrivals.push({ time: now, client });
  const deadline = AbortSignal.timeout(20_000);
  let submissionAttempted = false;
  try {
    // Keep the server's bounded in-flight slot even if the browser stops waiting.
    const result = await provider.execute(parsed.data, deadline, () => { submissionAttempted = true; });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (submissionAttempted) uncertain.set(fingerprint, Date.now() + DEDUPE_MS);
    return failure(deadline.aborted
      ? new ExecutionError("execution_timeout", 504, "Stopped waiting for execution. The remote job may still be running.")
      : error instanceof ExecutionError ? error
        : new ExecutionError("provider_unavailable", 502, "The execution service is unavailable."));
  } finally {
    active.delete(fingerprint);
  }
}

import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rmdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { cases } from "@/lib/backend/hosted-pilot/cases";
import type { Turn } from "@/lib/local-tutor/contract";
import { runPilot } from "@/lib/backend/hosted-pilot/provider";
import { readBoundedJson } from "@/lib/backend/request-body";
import { jsonError, jsonOk } from "@/lib/backend/response";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const env = process.env;
  if (env.NODE_ENV === "production" || env.VERCEL !== undefined || env.VERCEL_ENV !== undefined ||
      env.VERCEL_TARGET_ENV !== undefined || env.PADHAI_GEMMA_PILOT !== "local" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)) {
    return jsonError("Pilot unavailable.", 403);
  }
  const operator = env.PADHAI_PILOT_OPERATOR;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (!operator || operator.length < 32 ||
      !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${operator}`))) {
    return jsonError("Pilot authorization required.", 403);
  }
  const account = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_WORKERS_AI_TOKEN;
  const directory = env.PADHAI_PILOT_LEDGER_DIR;
  if (!account || !token || !directory || !isAbsolute(directory)) return jsonError("Pilot is not configured.", 503);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return jsonError("Expected JSON.", 415);
  let data: unknown;
  try {
    const parsed = await readBoundedJson(request, 160);
    if (!parsed) return jsonError("Pilot request too large.", 413);
    data = parsed.data;
  } catch {
    return jsonError("Invalid JSON.", 400);
  }
  if (!data || typeof data !== "object" || Object.keys(data).length !== 1 || !("caseId" in data) ||
      typeof data.caseId !== "number" || !Number.isInteger(data.caseId) || data.caseId < 1 || data.caseId > cases.length) {
    return jsonError("Choose an allowlisted synthetic case.", 400);
  }
  if (request.signal.aborted) return jsonError("Pilot request cancelled.", 408);
  const model = env.PADHAI_PILOT_MODEL === "qwen" ? "qwen" : "gemma";
  const caseId = data.caseId;
  const lock = join(directory, "dispatch.lock");
  try {
    await mkdir(lock);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EEXIST"
      ? jsonError("Pilot dispatch busy.", 429) : jsonError("Pilot budget unavailable.", 503);
  }
  try {
    const history: Turn[] = [];
    for (let previous = cases[caseId - 1].preceding; previous; previous = cases[previous - 1].preceding) {
      let answer: string;
      try {
        answer = await readFile(join(directory, `${model}-reply-${previous}`), "utf8");
      } catch {
        return jsonError("Complete the preceding synthetic turn first.", 409);
      }
      history.unshift({ role: "user", content: cases[previous - 1].question }, { role: "assistant", content: answer.slice(0, 450) });
    }
    try {
      await writeFile(join(directory, `${model}-case-${caseId}`), "", { flag: "wx", mode: 0o600 });
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "EEXIST"
        ? jsonError("Pilot budget for this case is exhausted.", 429) : jsonError("Pilot budget unavailable.", 503);
    }
    const result = await runPilot(caseId - 1, account, token, request.signal, model, history);
    if ("upstreamStatus" in result) return jsonOk(result, result.upstreamStatus === 429 ? 429 : 502);
    await writeFile(join(directory, `${model}-reply-${caseId}`), result.answer, { flag: "wx", mode: 0o600 });
    return jsonOk(result);
  } catch {
    return jsonError("Pilot provider request failed.", 502);
  } finally {
    await rmdir(lock).catch(() => {});
  }
}

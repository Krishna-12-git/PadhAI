import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, rmdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { adaptiveCases, cases } from "@/lib/backend/hosted-pilot/cases";
import type { Turn } from "@/lib/local-tutor/contract";
import { ADAPTIVE_INPUT_LIMIT, COMPLETION_LIMIT, pilotNeurons, runPilot } from "@/lib/backend/hosted-pilot/provider";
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
  const adaptive = env.PADHAI_PILOT_VARIANT === "adaptive";
  const scenarios = adaptive ? adaptiveCases : cases;
  if (!data || typeof data !== "object" || Object.keys(data).length !== 1 || !("caseId" in data) ||
      typeof data.caseId !== "number" || !Number.isInteger(data.caseId) || data.caseId < 1 || data.caseId > scenarios.length) {
    return jsonError("Choose an allowlisted synthetic case.", 400);
  }
  if (request.signal.aborted) return jsonError("Pilot request cancelled.", 408);
  const model = env.PADHAI_PILOT_MODEL === "qwen" ? "qwen" : "gemma";
  if (adaptive && model !== "gemma") return jsonError("Adaptive pilot requires Gemma.", 403);
  const budgeted = adaptive || model === "qwen";
  const run = adaptive ? "gemma-adaptive" : model;
  const caseId = data.caseId;
  const utcDay = new Date().toISOString().slice(0, 10);
  const accountUsage = Number(env.PADHAI_PILOT_ACCOUNT_NEURONS);
  const runLimit = adaptive ? scenarios.length * pilotNeurons(model, ADAPTIVE_INPUT_LIMIT + 128, COMPLETION_LIMIT) : 5_000;
  const allowance = Math.min(runLimit, 8_000 - Math.ceil(accountUsage));
  if (budgeted && (env.PADHAI_PILOT_QUOTA_DAY !== utcDay ||
      !env.PADHAI_PILOT_ACCOUNT_NEURONS?.trim() || !Number.isFinite(accountUsage) || accountUsage < 0 || allowance <= 0)) {
    return jsonError("Verified daily pilot allowance is required.", 403);
  }
  const lock = join(directory, "dispatch.lock");
  try {
    await mkdir(lock);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EEXIST"
      ? jsonError("Pilot dispatch busy.", 429) : jsonError("Pilot budget unavailable.", 503);
  }
  try {
    const history: Turn[] = [];
    for (let previous = scenarios[caseId - 1].preceding; previous; previous = scenarios[previous - 1].preceding) {
      let answer: string;
      try {
        answer = await readFile(join(directory, `${run}-reply-${previous}`), "utf8");
      } catch {
        return jsonError("Complete the preceding synthetic turn first.", 409);
      }
      history.unshift({ role: "user", content: scenarios[previous - 1].question }, { role: "assistant", content: adaptive ? answer : answer.slice(0, 450) });
    }
    try {
      await writeFile(join(directory, `${run}-case-${caseId}`), "", { flag: "wx", mode: 0o600 });
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "EEXIST"
        ? jsonError("Pilot budget for this case is exhausted.", 429) : jsonError("Pilot budget unavailable.", 503);
    }
    const budgetFile = join(directory, `qwen-budget-${utcDay}`);
    let reserved = 0;
    let used = 0;
    let exhausted = false;
    const saveBudget = async (value: number) => {
      await writeFile(budgetFile + ".next", String(value), { mode: 0o600 });
      await rename(budgetFile + ".next", budgetFile);
    };
    const reserve = async (neurons: number) => {
      try {
        const stored = await readFile(budgetFile, "utf8");
        used = /^\d+$/.test(stored) ? Number(stored) : NaN;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      if (new Date().toISOString().slice(0, 10) !== utcDay || !Number.isSafeInteger(used) || used < 0 || used + neurons > allowance) {
        exhausted = true;
        return;
      }
      await saveBudget(used + neurons);
      reserved = neurons;
    };
    let result;
    try {
      result = await runPilot(caseId - 1, account, token, request.signal, model, history, budgeted ? async (neurons) => {
        await reserve(neurons);
        if (exhausted) throw new Error("Pilot allowance exhausted.");
      } : undefined, adaptive);
    } catch (error) {
      if (exhausted) return jsonError("Pilot allowance exhausted.", 429);
      throw error;
    }
    if (budgeted && "inputTokens" in result && result.inputTokens != null && result.outputTokens != null) {
      const actual = pilotNeurons(model, result.inputTokens, result.outputTokens);
      if (actual > reserved || result.outputTokens > COMPLETION_LIMIT ||
          (result.reasoningTokens != null && result.reasoningTokens > result.outputTokens)) {
        await saveBudget(allowance);
        return jsonError("Provider usage exceeded its declared budget bounds.", 429);
      }
      await saveBudget(used + actual);
    }
    if ("upstreamStatus" in result) return jsonOk(result, result.upstreamStatus === 429 ? 429 : 502);
    const { ledgerReply, ...visible } = result;
    await writeFile(join(directory, `${run}-reply-${caseId}`), ledgerReply ?? visible.answer, { flag: "wx", mode: 0o600 });
    return jsonOk(visible);
  } catch {
    return jsonError("Pilot provider request failed.", 502);
  } finally {
    await rmdir(lock).catch(() => {});
  }
}

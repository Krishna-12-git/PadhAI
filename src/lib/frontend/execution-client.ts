import {
  ExecutionFailureSchema, ExecutionResultSchema, type ExecutionRequest,
} from "@/lib/shared/execution-contract";

export async function runCode(input: ExecutionRequest, signal: AbortSignal) {
  const response = await fetch("/api/execute", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
    signal,
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ExecutionFailureSchema.safeParse(data);
    if (error.success) return { ok: false as const, message: error.data.message };
    return { ok: false as const, message: "Execution is unavailable. Try again shortly." };
  }
  const parsed = ExecutionResultSchema.safeParse(data);
  if (!parsed.success) return { ok: false as const, message: "The execution service returned an invalid result." };
  return { ok: true as const, result: parsed.data };
}

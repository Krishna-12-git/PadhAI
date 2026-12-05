import type { ExecutionFailure, ExecutionRequest, ExecutionResult } from "@/lib/shared/execution-contract";

export interface ExecutionProvider {
  execute(request: ExecutionRequest, signal: AbortSignal, onSubmission?: () => void): Promise<ExecutionResult>;
}

export class ExecutionError extends Error {
  constructor(
    readonly status: ExecutionFailure["status"],
    readonly httpStatus: number,
    message: string,
    readonly retryAfter?: number
  ) {
    super(message);
  }
}

export async function boundedJson(body: ReadableStream<Uint8Array> | null, limit: number, signal?: AbortSignal): Promise<unknown> {
  if (!body) throw new SyntaxError("Missing body");
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    signal?.throwIfAborted();
    for (;;) {
      const chunk = await reader.read();
      signal?.throwIfAborted();
      if (chunk.done) return JSON.parse(text + decoder.decode()) as unknown;
      length += chunk.value.byteLength;
      if (length > limit) throw new RangeError("Body exceeds size limit");
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}

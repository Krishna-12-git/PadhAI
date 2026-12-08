import type { WorkerReply, WorkerRequest } from "./contract";

export async function browserCanRunTutor() {
  if (!window.isSecureContext) return false;
  const { gpu } = navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: ReadonlySet<string> } | null> } };
  const adapter = await gpu?.requestAdapter();
  return adapter?.features.has("shader-f16") ?? false;
}

export function createTutorWorker(onMessage: (value: WorkerReply) => void, onError: () => void) {
  const worker = new Worker(new URL("./inference.worker.ts", import.meta.url));
  worker.onmessage = (event: MessageEvent<WorkerReply>) => onMessage(event.data);
  worker.onerror = onError;
  worker.onmessageerror = onError;
  return { send: (message: WorkerRequest) => worker.postMessage(message), dispose: () => worker.terminate() };
}

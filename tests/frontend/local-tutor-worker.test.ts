import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WorkerRequest } from "@/lib/local-tutor/contract";

const onnx = vi.hoisted(() => ({
  pipeline: vi.fn(),
  interrupt: vi.fn(),
}));
vi.mock("@huggingface/transformers", () => ({
  env: {},
  pipeline: onnx.pipeline,
  InterruptableStoppingCriteria: class { interrupt = onnx.interrupt; },
}));

let receive: (event: { data: WorkerRequest }) => Promise<void>;
const send = vi.fn();
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  const worker = { postMessage: send, onmessage: receive };
  vi.stubGlobal("self", worker);
  await import("@/lib/local-tutor/inference.worker");
  receive = worker.onmessage;
});
afterEach(() => vi.unstubAllGlobals());

it("initializes only once and reports completion after the pipeline is ready", async () => {
  const ready = Promise.withResolvers<unknown>();
  onnx.pipeline.mockReturnValue(ready.promise);
  const load = receive({ data: { type: "load" } });
  await receive({ data: { type: "load" } });
  expect(onnx.pipeline).toHaveBeenCalledOnce();
  expect(onnx.pipeline.mock.calls[0][2]).toMatchObject({
    dtype: "q4f16", device: "webgpu", session_options: { graphOptimizationLevel: "disabled" },
  });
  const progress = onnx.pipeline.mock.calls[0][2].progress_callback;
  progress({ status: "progress", file: "model.onnx", progress: 99.8 });
  expect(send).toHaveBeenLastCalledWith({ type: "progress", percent: 99 });
  ready.resolve(vi.fn());
  await load;
  expect(send).toHaveBeenLastCalledWith({ type: "ready" });
});

it("reports unusable discussion output and retains working explicit solution generation", async () => {
  const model = Object.assign(vi.fn().mockResolvedValue([{ generated_text: "Topic: Stacks\n```js\nreturn 1\n```" }]), {
    tokenizer: { apply_chat_template: vi.fn().mockReturnValue("test prompt") },
  });
  onnx.pipeline.mockResolvedValue(model);
  await receive({ data: { type: "load" } });
  const input = { type: "generate", id: 4, mode: "discussion", history: [], question: "Explain stacks." } as const;
  await receive({ data: { ...input, history: [] } });
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "error", id: 4 }));
  await receive({ data: { ...input, id: 5, mode: "solution", history: [] } });
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "result", id: 5 }));
  expect(model.tokenizer.apply_chat_template).toHaveBeenLastCalledWith(expect.any(Array), expect.objectContaining({ enable_thinking: false }));
});

it("reports a load failure and allows a later retry", async () => {
  onnx.pipeline.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValueOnce(vi.fn());
  await receive({ data: { type: "load" } });
  expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "error", message: expect.stringContaining("downloaded") }));
  await receive({ data: { type: "load" } });
  expect(send).toHaveBeenLastCalledWith({ type: "ready" });
});

it("identifies the observed ONNX allocation error without exposing runtime details", async () => {
  onnx.pipeline.mockRejectedValue(new Error("Can't create a session. ERROR_CODE: 6, ERROR_MESSAGE: std::bad_alloc"));
  await receive({ data: { type: "load" } });
  expect(send).toHaveBeenLastCalledWith({
    type: "error", message: "The browser ran out of storage or memory while loading the model.",
  });
});

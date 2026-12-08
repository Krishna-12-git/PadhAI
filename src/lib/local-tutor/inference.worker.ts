import { env, InterruptableStoppingCriteria, pipeline, type TextGenerationPipeline } from "@huggingface/transformers";
import { MODEL, MODEL_REVISION, parseLocalReply, tutorMessages, type WorkerReply, type WorkerRequest } from "./contract";

const send = (reply: WorkerReply) => self.postMessage(reply);

function loadError(error: unknown) {
  const detail = error instanceof Error ? error.message : "";
  if (/quota|out of memory|allocation failed|std::bad_alloc/i.test(detail)) {
    return "The browser ran out of storage or memory while loading the model.";
  }
  if (/fetch|network|stream|http|download/i.test(detail)) {
    return "The model assets could not be downloaded. Check your connection and retry.";
  }
  if (/webgpu|adapter|shader|backend|gpu device/i.test(detail)) {
    return "The browser GPU runtime could not initialize this model.";
  }
  return "The local model could not initialize. Try a supported browser with more available memory.";
}
env.allowLocalModels = false;
env.useBrowserCache = true;
let model: TextGenerationPipeline | undefined;
let loading = false;
let stopping: InterruptableStoppingCriteria | undefined;

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === "stop") {
    stopping?.interrupt();
    return;
  }
  if (data.type === "load") {
    if (loading || model) return;
    loading = true;
    try {
      model = await pipeline("text-generation", MODEL, {
        revision: MODEL_REVISION,
        device: "webgpu",
        dtype: "q4f16",
        // The pinned monolithic graph reproducibly failed allocation during
        // default ORT Web session creation. Disabling optimization let the
        // same graph and adapter initialize and run.
        session_options: { graphOptimizationLevel: "disabled" },
        progress_callback: (event) => {
          if (event.status === "progress" && event.file.endsWith(".onnx")) {
            send({ type: "progress", percent: Math.floor(event.progress) });
          }
        },
      });
      send({ type: "ready" });
    } catch (error) {
      send({ type: "error", message: loadError(error) });
    } finally {
      loading = false;
    }
    return;
  }
  if (!model || stopping) return;
  const stop = new InterruptableStoppingCriteria();
  stopping = stop;
  try {
    const templateOptions = { tokenize: false as const, add_generation_prompt: true, enable_thinking: false };
    const prompt = model.tokenizer.apply_chat_template(tutorMessages(data), templateOptions);
    const output = await model(prompt, {
      do_sample: false,
      max_new_tokens: data.mode === "solution" ? 460 : 260,
      return_full_text: false,
      stopping_criteria: [stop],
    });
    const first = output[0];
    const text = first && !Array.isArray(first) ? first.generated_text : undefined;
    const reply = typeof text === "string" ? parseLocalReply(text, data.mode) : undefined;
    if (reply) send({ type: "result", id: data.id, reply });
    else send({ type: "error", id: data.id, message: "The model did not produce a usable reply for this mode. Try asking for one concept or a smaller example." });
  } catch {
    send({ type: "error", id: data.id, message: "Local generation stopped unexpectedly. Try a shorter question or reload the model." });
  } finally {
    stopping = undefined;
  }
};

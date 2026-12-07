import { env, InterruptableStoppingCriteria, pipeline, type TextGenerationPipeline } from "@huggingface/transformers";
import { MODEL, MODEL_REVISION, parseLocalReply, tutorMessages, type WorkerReply, type WorkerRequest } from "./contract";

const send = (reply: WorkerReply) => self.postMessage(reply);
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
        progress_callback: (event) => {
          if (event.status === "progress" && event.file.endsWith(".onnx")) {
            send({ type: "progress", percent: Math.floor(event.progress) });
          }
        },
      });
      send({ type: "ready" });
    } catch {
      send({ type: "error", message: "The local model could not load. Check your connection, browser GPU support and available memory, then retry." });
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

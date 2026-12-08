import { afterEach, expect, it, vi } from "vitest";
import { browserCanRunTutor, createTutorWorker } from "@/lib/local-tutor/runtime";

afterEach(() => vi.unstubAllGlobals());

it("requires a secure context, an adapter and shader-f16", async () => {
  const requestAdapter = vi.fn();
  vi.stubGlobal("navigator", { gpu: { requestAdapter } });
  vi.stubGlobal("isSecureContext", false);
  expect(await browserCanRunTutor()).toBe(false);
  expect(requestAdapter).not.toHaveBeenCalled();

  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("navigator", {});
  expect(await browserCanRunTutor()).toBe(false);

  vi.stubGlobal("navigator", { gpu: { requestAdapter } });
  requestAdapter.mockResolvedValueOnce(null).mockResolvedValueOnce({ features: new Set() })
    .mockResolvedValueOnce({ features: new Set(["shader-f16"]) });
  expect(await browserCanRunTutor()).toBe(false);
  expect(await browserCanRunTutor()).toBe(false);
  expect(await browserCanRunTutor()).toBe(true);
});

it("routes worker replies and transport failures and terminates on disposal", () => {
  const worker = {
    postMessage: vi.fn(), terminate: vi.fn(),
    onmessage: vi.fn<(event: { data: unknown }) => void>(), onerror: () => {}, onmessageerror: () => {},
  };
  vi.stubGlobal("Worker", class { constructor() { return worker; } });
  const onMessage = vi.fn();
  const onError = vi.fn();
  const tutor = createTutorWorker(onMessage, onError);
  tutor.send({ type: "load" });
  worker.onmessage({ data: { type: "ready" } });
  worker.onerror();
  worker.onmessageerror();
  tutor.dispose();

  expect(worker.postMessage).toHaveBeenCalledWith({ type: "load" });
  expect(onMessage).toHaveBeenCalledWith({ type: "ready" });
  expect(onError).toHaveBeenCalledTimes(2);
  expect(worker.terminate).toHaveBeenCalledOnce();
});

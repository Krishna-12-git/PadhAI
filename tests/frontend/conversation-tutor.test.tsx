import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { WorkerReply } from "@/lib/local-tutor/contract";

const runtime = vi.hoisted(() => ({
  supported: vi.fn(),
  create: vi.fn(),
  send: vi.fn(),
  dispose: vi.fn(),
  deliver: undefined as ((value: WorkerReply) => void) | undefined,
}));
vi.mock("@/lib/local-tutor/runtime", () => ({
  browserCanRunTutor: runtime.supported,
  createTutorWorker: runtime.create,
}));

import { ConversationTutor } from "@/components/learning/ConversationTutor";

beforeEach(() => {
  vi.clearAllMocks();
  runtime.supported.mockResolvedValue(true);
  runtime.create.mockImplementation((deliver) => {
    runtime.deliver = deliver;
    return { send: runtime.send, dispose: runtime.dispose };
  });
});
afterEach(cleanup);

async function start() {
  fireEvent.click(await screen.findByRole("button", { name: "Load on-device tutor" }));
  expect(runtime.send).toHaveBeenCalledWith({ type: "load" });
  runtime.deliver?.({ type: "ready" });
  return screen.findByRole("button", { name: "Send" });
}

it("requires explicit load and send, and leaves arbitrary educational questions in discussion", async () => {
  render(<ConversationTutor />);
  const input = screen.getByRole("textbox", { name: "Ask PadhAI" });
  fireEvent.change(input, { target: { value: "Why do stars appear to twinkle?" } });
  await screen.findByRole("button", { name: "Load on-device tutor" });
  expect(runtime.create).not.toHaveBeenCalled();
  const send = await start();
  expect(input).toHaveValue("Why do stars appear to twinkle?");
  fireEvent.click(send);
  expect(runtime.send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "generate", mode: "discussion", question: "Why do stars appear to twinkle?" }));
});

it("uses explicit solution mode and does not run generation for a direct answer request", async () => {
  render(<ConversationTutor />);
  const send = await start();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Give me the full solution to x + 2 = 5" } });
  fireEvent.click(send);
  expect(runtime.send).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Get Solution" }));
  expect(runtime.send).toHaveBeenLastCalledWith(expect.objectContaining({ type: "generate", mode: "solution" }));
});

it("ignores generation after Stop and keeps new chats separate", async () => {
  render(<ConversationTutor />);
  const send = await start();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "How does gravity work?" } });
  fireEvent.click(send);
  const request = runtime.send.mock.lastCall?.[0];
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  fireEvent.click(screen.getByRole("button", { name: "New Chat" }));
  runtime.deliver?.({ type: "result", id: request.id, reply: { prose: "Stale reply" } });
  expect(screen.queryByText("Stale reply")).toBeNull();
  expect(screen.getByRole("textbox")).toHaveValue("");
  expect(runtime.dispose).toHaveBeenCalledOnce();
});

it("explains unsupported hardware without launching a worker", async () => {
  runtime.supported.mockResolvedValue(false);
  render(<ConversationTutor />);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("WebGPU"));
  expect(screen.queryByRole("button", { name: "Load on-device tutor" })).toBeNull();
  expect(runtime.create).not.toHaveBeenCalled();
});

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

async function openSetup() {
  const setup = screen.queryByRole("button", { name: "Load on-device tutor" });
  if (setup) return setup;
  fireEvent.click(await screen.findByRole("button", { name: "Tutor setup" }));
  return screen.findByRole("button", { name: "Load on-device tutor" });
}

async function start() {
  fireEvent.click(await openSetup());
  expect(runtime.send).toHaveBeenCalledWith({ type: "load" });
  runtime.deliver?.({ type: "ready" });
  return screen.findByRole("button", { name: "Send" });
}

it("requires explicit load and send, and leaves arbitrary educational questions in discussion", async () => {
  render(<ConversationTutor />);
  const input = screen.getByRole("textbox", { name: "Ask PadhAI" });
  fireEvent.change(input, { target: { value: "Why do stars appear to twinkle?" } });
  await screen.findByRole("button", { name: "Tutor setup" });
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
  fireEvent.click(screen.getByRole("button", { name: "New Conversation" }));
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

it("retains the draft after an initialization failure and starts a fresh worker on retry", async () => {
  render(<ConversationTutor />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Explain magnetic induction." } });
  fireEvent.click(await openSetup());
  act(() => runtime.deliver?.({ type: "progress", percent: 100 }));
  expect(screen.getByRole("status")).toHaveTextContent("Initializing the model");
  act(() => runtime.deliver?.({ type: "error", message: "Model session failed." }));
  expect(screen.getByRole("status")).toHaveTextContent("Model session failed.");
  expect(screen.getByRole("textbox")).toHaveValue("Explain magnetic induction.");
  expect(runtime.dispose).toHaveBeenCalledOnce();
  const send = await start();
  expect(send).toBeEnabled();
  expect(runtime.create).toHaveBeenCalledTimes(2);
});

it("stores a reply in its originating chat and supplies context only for that chat", async () => {
  render(<ConversationTutor />);
  const send = await start();
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "Why does metal feel colder than wood?" } });
  fireEvent.click(send);
  const request = runtime.send.mock.lastCall?.[0];
  fireEvent.click(screen.getByRole("button", { name: "New Conversation" }));
  act(() => runtime.deliver?.({ type: "result", id: request.id, reply: { prose: "Consider heat transfer." } }));
  expect(screen.queryByText("Consider heat transfer.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Why does metal feel colder than wood?" }));
  expect(await screen.findByText("Consider heat transfer.")).toBeVisible();
  fireEvent.change(input, { target: { value: "What if both are warm?" } });
  fireEvent.click(send);
  expect(runtime.send).toHaveBeenLastCalledWith(expect.objectContaining({
    question: "What if both are warm?",
    history: [
      { role: "user", content: "Why does metal feel colder than wood?" },
      { role: "assistant", content: "Consider heat transfer.", solution: false },
    ],
  }));
});

it("uses editable starters without starting model setup or submitting a prompt", async () => {
  render(<ConversationTutor />);
  const input = screen.getByRole("textbox", { name: "Ask PadhAI" });
  fireEvent.change(input, { target: { value: "My draft" } });
  fireEvent.click(screen.getByRole("button", { name: /Visualize a concept/ }));
  expect(input).toHaveValue("My draft\n\nDescribe a simple sketch I can draw to understand ");
  expect(input).toHaveFocus();
  expect(runtime.create).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
});

it("displays the PadhAI tagline, toggles the desktop sidebar cleanly, and submits with Ctrl+Enter", async () => {
  render(<ConversationTutor />);
  expect(screen.getByText("Learn differently. Think independently.")).toBeVisible();
  expect(screen.getByRole("complementary", { name: "PadhAI sidebar" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
  expect(screen.queryByRole("complementary", { name: "PadhAI sidebar" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
  expect(screen.getByRole("complementary", { name: "PadhAI sidebar" })).toBeVisible();

  await start();
  const input = screen.getByRole("textbox", { name: "Ask PadhAI" });
  fireEvent.change(input, { target: { value: "Line 1\nLine 2" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(runtime.send).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
  expect(runtime.send).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "generate",
    mode: "discussion",
    question: "Line 1\nLine 2",
  }));
});

it("uses hosted chat after an invite without loading a model or sending saved preferences", async () => {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ prose: "Gravity pulls objects toward each other." }));
  vi.stubGlobal("fetch", fetcher);
  try {
    render(<ConversationTutor hostedBeta="ready" />);
    expect(screen.getByText(/sent to Cloudflare Workers AI/i)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Tutor setup" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Ask PadhAI" }), { target: { value: "Explain gravity." } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("Gravity pulls objects toward each other.");
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe("/api/beta");
    expect(JSON.parse(String(options?.body))).toEqual({ action: "chat", mode: "discussion", question: "Explain gravity.", history: [] });
    fireEvent.click(screen.getByRole("button", { name: "Get Solution" }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body)).mode).toBe("solution");
    expect(await screen.findByRole("heading", { name: "PadhAI · Get Solution response" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: /Worked solution/ })).toBeNull();
    expect(runtime.supported).not.toHaveBeenCalled();
    expect(runtime.create).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("offers only invite access until the hosted session is authorized", () => {
  render(<ConversationTutor hostedBeta="locked" />);
  expect(screen.getByRole("form", { name: "Hosted tutor invite" })).toBeVisible();
  expect(screen.getByRole("checkbox")).toBeRequired();
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  expect(runtime.create).not.toHaveBeenCalled();
});

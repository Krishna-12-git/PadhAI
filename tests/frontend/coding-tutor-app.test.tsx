// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CodingTutorApp } from "@/components/learning/CodingTutorApp";
import { resumeMessage } from "@/lib/learning-memory/contract";
import { STORAGE_KEY } from "@/lib/learning-memory/storage";
import type { CodingTutorRequest } from "@/lib/backend/coding-tutor-contract";

const solution = {
  mode: "solution", approach: "Track items in a set.",
  source_code: "def add(item):\n    seen.add(item)",
  explanation: ["Start with an empty set.", "Record each item."],
  dry_run: "For [1, 1], the set is {1}.",
  time_complexity: "O(n)", space_complexity: "O(n)",
  edge_cases: ["An empty list returns no duplicates."],
};

function discussion(
  reply: Partial<{ feedback: string; hint: string | null; snippet: string | null }> = {},
  context: { active?: boolean; topic?: string; preset?: boolean; switched?: boolean } = {}
) {
  return Response.json({ mode: "discussion", feedback: "Bhai, try a smaller example.", hint: null, snippet: null, ...reply }, {
    headers: {
      "X-PadhAI-Active-Problem": String(context.active ?? true),
      ...(context.topic ? { "X-PadhAI-Topic": encodeURIComponent(context.topic) } : {}),
      ...(context.preset ? { "X-PadhAI-Preset": "binary-search-31" } : {}),
      ...(context.switched ? { "X-PadhAI-Topic-Switched": "true" } : {}),
    },
  });
}

function mockTutor(handle: (input: CodingTutorRequest, signal?: AbortSignal | null) => Response | Promise<Response>) {
  const calls: CodingTutorRequest[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    if (url === "/api/health") return Response.json({
      ok: true, status: "ok", service: "PadhAI", timestamp: "2026-12-06",
      gemini: { configured: true, model: "test", phase: "active" },
    });
    expect(url).toBe("/api/tutor/v2");
    const input = JSON.parse(String(options?.body)) as CodingTutorRequest;
    calls.push(input);
    return handle(input, options?.signal);
  });
  return calls;
}

async function start() {
  const user = userEvent.setup();
  render(<CodingTutorApp localAI />);
  await user.click(screen.getByRole("button", { name: /Start Learning/ }));
  await screen.findByRole("heading", { name: "Coding Tutor" });
  return user;
}

const message = () => screen.getByRole("textbox", { name: "Your message" });
const send = () => screen.getByRole("button", { name: "Send message" });
const getSolution = () => screen.getByRole("button", { name: "Get Solution" });

async function discuss(text: string) {
  fireEvent.change(message(), { target: { value: text } });
  fireEvent.click(send());
  await waitFor(() => expect(message()).toHaveValue(""));
}

describe("Phase 1B Coding Tutor workspace", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("opts into local memory, preserves it across a fresh conversation, and resumes only on Send", async () => {
    const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
    const modal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
    const close = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.open = true; } });
    Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.open = false; } });
    Object.defineProperty(navigator, "locks", { configurable: true, value: { request: async (_name: string, options: unknown, operation?: () => unknown) => (operation ?? options as () => unknown)() } });
    try {
      const calls = mockTutor((input) => input.action === "reset" ? Response.json({ ok: true, reset: true })
        : Response.json({ mode: "discussion", feedback: "Start with two queue entries.", hint: null, snippet: null,
          memoryEvent: { id: crypto.randomUUID(), topic: "Queues", objective: "Understand removal order" },
        }, { headers: { "X-PadhAI-Active-Problem": "true" } }));
      const user = await start();
      const trigger = screen.getByRole("button", { name: "Learning memory" });
      trigger.focus();
      await user.keyboard("{Enter}");
      const dashboard = within(await screen.findByRole("dialog", { name: "Learning memory" }));
      expect(dashboard.getByText(/No saved topics yet/)).toBeVisible();
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(calls).toHaveLength(0);
      await user.click(dashboard.getByRole("button", { name: "Enable learning memory" }));
      await dashboard.findByText("Learning memory enabled.");
      await user.click(dashboard.getByRole("button", { name: "Close learning memory" }));
      await waitFor(() => expect(trigger).toHaveFocus());
      await discuss("How do queues work?");
      await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toContain("Understand removal order"));
      expect(calls[0]).toMatchObject({ action: "discuss", remember: true });
      await user.click(screen.getByRole("button", { name: "New Conversation" }));
      await waitFor(() => expect(getSolution()).toBeDisabled());
      expect(localStorage.getItem(STORAGE_KEY)).toContain("Queues");
      await user.click(trigger);
      await user.click(await screen.findByText("Queues", { selector: "summary" }));
      await user.click(screen.getByRole("button", { name: "Prepare resume message" }));
      expect(message()).toHaveValue(resumeMessage("Queues"));
      expect(calls).toHaveLength(2);
      expect(getSolution()).toBeDisabled();
      await user.click(send());
      await waitFor(() => expect(calls).toHaveLength(3));
      expect(calls[2]).toMatchObject({ action: "discuss", resume_memory: {
        topic: "Queues", objective: "Understand removal order", preferences: {},
      } });
      expect(calls[2]).not.toHaveProperty("code");
      expect(calls[2]).not.toHaveProperty("assessment_id");
    } finally {
      if (originalLocks) Object.defineProperty(navigator, "locks", originalLocks);
      else Reflect.deleteProperty(navigator, "locks");
      if (modal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", modal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
      if (close) Object.defineProperty(HTMLDialogElement.prototype, "close", close);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
    }
  });

  it("offers optional follow-ups that preserve drafts and wait for explicit submission", async () => {
    const calls = mockTutor(() => discussion());
    const user = await start();
    await discuss("What are stacks?");
    fireEvent.change(message(), { target: { value: "Focus on the top item." } });
    await user.click(screen.getByText("Ways to follow up"));
    await user.click(screen.getByRole("button", { name: "Explain more simply" }));
    expect(message()).toHaveValue("Please explain this more simply.\nFocus on the top item.");
    expect(message()).toHaveFocus();
    expect(calls).toHaveLength(1);
    await user.click(send());
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toMatchObject({ action: "discuss", message: "Please explain this more simply.\nFocus on the top item." });
  });

  it("supports keyboard practice, explicit grading, and retry drafts without overwriting chat", async () => {
    const card = {
      id: crypto.randomUUID(), questionIndex: 0, total: 1, expiresAt: Date.now() + 60_000,
      question: { type: "multiple", concept: "Queue order", difficulty: "introductory",
        prompt: "Pick queue operations.", options: ["Add at the back", "Remove from the front", "Remove the latest item"] },
    };
    const calls = mockTutor((input) => {
      if (input.action === "assess_answer") return Response.json({
        mode: "assessment", assessment: { ...card, result: {
          outcome: "correct", method: "objective", feedback: "A queue is FIFO.",
        }, summary: ["correct"] },
      });
      if (input.action === "assess_dismiss") return Response.json({ mode: "assessment", assessment: null });
      return Response.json({
        mode: "discussion", feedback: "Try an optional question.", hint: null, snippet: null, assessment: card,
      }, { headers: { "X-PadhAI-Active-Problem": "true" } });
    });
    const user = await start();
    await discuss("Please quiz me on queues.");
    const practice = within(await screen.findByRole("region", { name: "Concept practice" }));
    fireEvent.change(message(), { target: { value: "My other question" } });
    const option = practice.getByRole("checkbox", { name: "Add at the back" });
    option.focus();
    await user.keyboard(" ");
    await user.click(practice.getByRole("checkbox", { name: "Remove from the front" }));
    expect(calls).toHaveLength(1);
    await user.click(practice.getByRole("button", { name: "Submit answer" }));
    expect(await practice.findByText("Correct")).toBeVisible();
    expect(calls[1]).toMatchObject({ action: "assess_answer", answer: [0, 1] });
    await user.click(practice.getByRole("button", { name: "Draft similar practice request" }));
    expect(message()).toHaveValue("Please give me another practice question on Queue order.\nMy other question");
    expect(calls).toHaveLength(2);
    await user.click(practice.getByRole("button", { name: "Dismiss practice" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Concept practice" })).toBeNull());
  });

  it("sends arbitrary multiline questions and code, keeps hints available and never infers solution mode", async () => {
    const calls = mockTutor(() => discussion({
      feedback: "Kaunsa item pehle aata hai?",
      hint: "Try two elements.",
      snippet: "print(queue[0])",
    }));
    const user = await start();
    expect(getSolution()).toBeDisabled();
    const question = "Why does my Python queue skip the first item?\nHere is what I expect.";
    fireEvent.change(message(), { target: { value: question } });
    await user.click(screen.getByText("Attach source code"));
    const code = "def check(queue):\n    return queue[0]";
    fireEvent.change(screen.getByRole("textbox", { name: "Source code to share" }), { target: { value: code } });
    await user.click(send());
    expect(await screen.findByText("Kaunsa item pehle aata hai?")).toBeInTheDocument();
    expect(calls[0]).toEqual({
      action: "discuss", session_id: expect.stringMatching(/^[\da-f-]{14}4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i),
      message: question, code,
    });
    for (const input of ["Can you clarify?", "Another hint please", "I still need a hint", "Give me the complete solution"]) {
      await discuss(input);
    }
    expect(calls).toHaveLength(5);
    expect(calls.slice(1).every((call) => call.action === "discuss" && call.expect_active)).toBe(true);
    expect(screen.getAllByText("Try two elements.")).toHaveLength(5);
    expect(screen.queryByRole("heading", { name: "Worked solution" })).not.toBeInTheDocument();
    const snippet = screen.getAllByLabelText("Illustrative code")[0];
    await user.click(within(snippet.parentElement!).getByRole("button", { name: "Copy code" }));
    expect(await navigator.clipboard.readText()).toBe("print(queue[0])");
  });

  it("renders the explicit worked solution as inert text and keeps the same session for follow-up", async () => {
    const calls = mockTutor((input) => input.action === "get_solution"
      ? Response.json({ ...solution, approach: "<img src=x onerror=alert(1)>" })
      : discussion());
    const user = await start();
    await discuss("How do sets help find duplicates?");
    await user.click(getSolution());
    const heading = await screen.findByRole("heading", { name: "Worked solution" });
    const card = within(heading.closest("article")!);
    for (const label of ["Approach", "Step-by-step explanation", "Example dry run", "Time complexity", "Space complexity", "Edge cases"]) {
      expect(card.getByText(label)).toBeInTheDocument();
    }
    expect(card.getByText(solution.source_code, { normalizer: (value) => value })).toBeInTheDocument();
    expect(card.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(heading.closest("article")?.querySelector("img")).toBeNull();
    await discuss("Why is the space complexity linear?");
    expect(calls.map((input) => input.action)).toEqual(["discuss", "get_solution", "discuss"]);
    expect(new Set(calls.map((input) => input.session_id)).size).toBe(1);
  });

  it("uses server topic metadata for casual turns, preset visualization, and topic changes", async () => {
    const calls = mockTutor((input) => {
      if (input.action === "get_solution") return Response.json(solution);
      if (input.action === "reset") return Response.json({ ok: true, reset: true });
      if (input.action === "discuss" && input.preset) return discussion({}, { preset: true, topic: "Binary Search" });
      if (input.action === "discuss" && input.message === "Movie recommendations?") {
        return discussion({ feedback: "Let’s return to binary search." }, { preset: true, topic: "Binary Search" });
      }
      if (input.action === "discuss" && input.message.startsWith("Switch")) {
        return discussion({ feedback: "Let’s talk about borrowing." }, { switched: true, topic: "Rust ownership" });
      }
      return discussion({ feedback: "Tell me what you’d like to learn about coding." }, { active: false });
    });
    const user = await start();
    await discuss("How was your weekend?");
    expect(getSolution()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "New Conversation" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Practice Binary Search" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "Practice Binary Search" }));
    expect(screen.queryByRole("button", { name: "Open Binary Search Lab" })).not.toBeInTheDocument();
    await user.click(send());
    const lab = await screen.findByRole("button", { name: "Open Binary Search Lab" });
    expect(calls.at(-1)).toMatchObject({ action: "discuss", preset: "binary-search-31" });
    await discuss("Movie recommendations?");
    expect(screen.getByText("Let’s return to binary search.")).toBeInTheDocument();
    expect(lab).toBeEnabled();
    await user.click(getSolution());
    expect(await screen.findByRole("heading", { name: "Worked solution" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Explore Binary Search/ })).not.toBeInTheDocument();
    await user.click(lab);
    expect(await screen.findByText(/The lab does not run submitted code/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back to Conversation/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Python" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Back to Conversation/ }));
    await discuss("Switch to Rust ownership.");
    expect(screen.getByText("Rust ownership")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Binary Search Lab" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Worked solution" })).not.toBeInTheDocument();
  });

  it("preserves failed drafts for expiration, rate limits, invalid payloads and network failures", async () => {
    let failure = 0;
    mockTutor((input) => {
      if (input.action === "reset") return Response.json({ ok: true, reset: true });
      failure++;
      if (failure === 1) return Response.json({ ok: false, error: "Rate limited." }, { status: 429, headers: { "Retry-After": "1" } });
      if (failure === 2) throw new TypeError("Failed to fetch");
      if (failure === 3) return Response.json(solution);
      if (failure === 4) return Response.json({ ok: false, error: "Provider unavailable." }, { status: 502 });
      if (failure === 5) return Response.json({ ok: false, error: "A tutor request is already in progress." }, { status: 409 });
      return Response.json({ ok: false, error: "Session expired. Start a new conversation." }, {
        status: 409, headers: { "X-PadhAI-Session-Unavailable": "true" },
      });
    });
    const user = await start();
    const draft = "Explain BFS\nwith an example.";
    fireEvent.change(message(), { target: { value: draft } });
    fireEvent.click(send());
    expect(await screen.findByRole("alert")).toHaveTextContent("Rate limited");
    expect(send()).toBeDisabled();
    expect(message()).toHaveValue(draft);
    await waitFor(() => expect(send()).toBeEnabled(), { timeout: 2000 });
    fireEvent.click(send());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("connection was interrupted"));
    fireEvent.click(send());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("invalid reply"));
    fireEvent.click(send());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Provider unavailable"));
    fireEvent.click(send());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("already in progress"));
    expect(send()).toBeEnabled();
    fireEvent.click(send());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Session expired"));
    expect(message()).toHaveValue(draft);
    expect(send()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "New Conversation" }));
    await waitFor(() => expect(send()).toBeEnabled());
    expect(message()).toHaveValue(draft);
  });

  it("prevents duplicate submissions and ignores old responses even when fetch ignores abort", async () => {
    let resolveOld!: (response: Response) => void;
    let oldSignal: AbortSignal | null | undefined;
    const calls = mockTutor((input, signal) => {
      if (input.action === "reset") return Response.json({ ok: true, reset: true });
      if (input.action === "discuss" && input.message === "Old question") {
        oldSignal = signal;
        return new Promise((resolve) => { resolveOld = resolve; });
      }
      return discussion({ feedback: "Fresh reply." });
    });
    const user = await start();
    fireEvent.change(message(), { target: { value: "Old question" } });
    const form = send().closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(calls).toHaveLength(1);
    expect(send()).toBeDisabled();
    expect(screen.getByText("PadhAI is thinking…")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New Conversation" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "New Conversation" })).toBeEnabled());
    expect(oldSignal?.aborted).toBe(true);
    expect(calls[1]).toEqual({ action: "reset", session_id: calls[0].session_id });
    await discuss("Fresh question");
    expect(calls[2].session_id).not.toBe(calls[0].session_id);
    await act(async () => resolveOld(discussion({ feedback: "Stale reply." })));
    expect(screen.getByText("Fresh reply.")).toBeInTheDocument();
    expect(screen.queryByText("Stale reply.")).not.toBeInTheDocument();
    expect(screen.queryByText("Old question")).not.toBeInTheDocument();
  });

  it("follows the latest message until the learner scrolls back", async () => {
    mockTutor(() => discussion());
    const user = await start();
    await discuss("Explain iterators.");
    const log = screen.getByRole("log", { name: "Tutor conversation" });
    Object.defineProperties(log, {
      scrollHeight: { value: 800, configurable: true },
      clientHeight: { value: 200, configurable: true },
    });
    await discuss("Why are iterators useful?");
    expect(log.scrollTop).toBe(800);
    log.scrollTop = 100;
    fireEvent.scroll(log);
    await discuss("How do they compare with arrays?");
    expect(log.scrollTop).toBe(100);
    await user.click(screen.getByRole("button", { name: "Jump to latest" }));
    expect(log.scrollTop).toBe(800);
  });

  it("retains light and dark theme switching in the active workspace", async () => {
    mockTutor(() => discussion());
    const user = await start();
    await user.click(screen.getByRole("button", { name: /switch to dark/i }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    await user.click(screen.getByRole("button", { name: /switch to light/i }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(message()).toBeVisible();
  });
});

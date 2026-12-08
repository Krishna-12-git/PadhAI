import { CodingTutorWorkspace } from "@/components/learning/CodingTutorWorkspace";
import { cleanup, act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { ConversationTutor } from "@/components/learning/ConversationTutor";
import { LearningDashboard } from "@/components/learning/LearningDashboard";
import { browserMemory, dispatchWithMemory, STORAGE_KEY } from "@/lib/learning-memory/storage";
import { emptyMemory, recordEvent } from "@/lib/learning-memory/model";
import { DAY } from "@/lib/learning-memory/contract";

const lockDescriptor = Object.getOwnPropertyDescriptor(navigator, "locks");
const modalDescriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const closeDescriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
function locks(request: unknown) {
  Object.defineProperty(navigator, "locks", { configurable: true, value: request ? { request } : undefined });
}
beforeEach(() => {
  localStorage.clear();
  locks(async (_name: string, options: unknown, callback?: () => unknown) => (callback ?? options as () => unknown)());
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.open = false; } });
});
afterEach(() => {
  cleanup();
  for (const [target, property, descriptor] of [
    [navigator, "locks", lockDescriptor],
    [HTMLDialogElement.prototype, "showModal", modalDescriptor],
    [HTMLDialogElement.prototype, "close", closeDescriptor],
  ] as const) {
    if (descriptor) Object.defineProperty(target, property, descriptor);
    else Reflect.deleteProperty(target, property);
  }
});
const state = () => browserMemory.read().memory!;
function seed() {
  const initial = emptyMemory(crypto.randomUUID(), true);
  const memory = recordEvent(initial, initial.generation, {
    id: crypto.randomUUID(), topic: "Queues", objective: "Understand removal order",
    demonstrated: "Can name the front", revisit: "Compare removal and insertion",
    misconception: { concept: "FIFO", summary: "Mixes up the two ends", status: "open" },
    practice: { concept: "FIFO", outcome: "partial", method: "ai", difficulty: "intermediate" },
  }, Date.now() - 2 * DAY);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  return memory;
}
function dashboard(resumeBlocked = false) {
  const close = vi.fn(), resume = vi.fn();
  const mounted = render(<LearningDashboard onClose={close} onResume={resume} resumeBlocked={resumeBlocked} />);
  return { close, resume, ...mounted, dialog: within(screen.getByRole("dialog")), user: userEvent.setup() };
}
const button = (name: string) => screen.getByRole("button", { name });

it("opens overdue topics without changing evidence or due time, then records explicit review and saves preferences", async () => {
  const before = seed();
  const { user } = dashboard();
  await user.click(screen.getByText("Queues", { selector: "summary" }));
  expect(state()).toEqual(before);
  expect(screen.getByText(/Partly correct \(AI feedback\)/)).toBeVisible();
  await user.click(button("Mark reviewed"));
  await screen.findByText(/Review recorded/);
  expect(state().topics[0]).toMatchObject({ reviewSource: "explicit", interval: 1, outcomes: before.topics[0].outcomes });
  expect(state().topics[0].dueAt).toBeGreaterThan(Date.now());
  await user.click(screen.getByText("Teaching preferences for resumed topics"));
  await user.selectOptions(screen.getByLabelText("Explanation depth"), "simple");
  await user.selectOptions(screen.getByLabelText("Explanation style"), "example");
  await user.selectOptions(screen.getByLabelText("Tutor language"), "Hindi");
  await user.selectOptions(screen.getByLabelText("Explanation style"), "");
  expect(state().preferences).toEqual({ depth: "simple", language: "Hindi" });
});

it("removes observations, rejects their in-flight writes, and clears records separately from pause", async () => {
  const before = seed();
  const { user } = dashboard(true);
  await user.click(screen.getByText("Queues", { selector: "summary" }));
  expect(button("Prepare resume message")).toBeDisabled();
  await user.click(button("Remove observation"));
  await screen.findByText("Observation removed.");
  await browserMemory.remember(before.generation, { id: crypto.randomUUID(), topic: "Trees" });
  expect(state().topics).toHaveLength(1);
  expect(state().topics[0].misconceptions).toEqual([]);
  await user.click(button("Remove tutor observations"));
  await screen.findByText("Tutor observations removed.");
  expect(state().topics[0].objective).toBeUndefined();
  await user.click(button("Disable learning memory"));
  await screen.findByText(/Memory paused/);
  expect(state().topics).toHaveLength(1);
  await user.click(button("Clear all learning memory"));
  await user.click(button("Keep data"));
  expect(state().topics).toHaveLength(1);
  await user.click(button("Clear all learning memory"));
  await user.click(button("Delete all saved data"));
  await screen.findByText(/cleared and turned off/);
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});

it("exports only learner-facing fields and confirms a topic deletion", async () => {
  seed();
  const { user } = dashboard();
  const create = vi.fn<(blob: Blob) => string>(() => "blob:memory");
  const revoke = vi.fn();
  const OriginalURL = URL;
  vi.stubGlobal("URL", Object.assign(class extends OriginalURL {}, { createObjectURL: create, revokeObjectURL: revoke }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    await user.click(button("Export JSON"));
    const blob = create.mock.calls[0][0];
    const content = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob);
    });
    expect(JSON.parse(content)).toEqual({ version: 2, enabled: true, topics: state().topics, preferences: {} });
    expect(click.mock.instances[0]).toHaveProperty("download", "padhai-learning-memory.json");
    await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:memory"));
  } finally {
    vi.unstubAllGlobals();
  }
  await user.click(screen.getByText("Queues", { selector: "summary" }));
  await user.click(button("Delete topic"));
  expect(state().topics).toHaveLength(1);
  await user.click(button("Confirm topic deletion"));
  expect(await screen.findByText(/No saved topics yet/)).toBeVisible();
});

it.each([
  ["{broken", /Saved memory is unreadable/],
  ['{"version":99}', /unsupported version/],
])("preserves unreadable data until explicit clear", async (raw, expected) => {
  localStorage.setItem(STORAGE_KEY, raw);
  const { user } = dashboard();
  expect(screen.getByText(expected)).toBeVisible();
  expect(button("Enable learning memory")).toBeDisabled();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  await user.click(button("Clear all learning memory"));
  await user.click(button("Delete all saved data"));
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});

it("keeps a failed preference write visible, and refreshes after cross-tab changes", async () => {
  const before = seed();
  const { user, close } = dashboard();
  await user.click(screen.getByText("Teaching preferences for resumed topics"));
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new DOMException("Full", "QuotaExceededError"); });
  await user.selectOptions(screen.getByLabelText("Tutor language"), "Hinglish");
  expect(await screen.findByText(/could not be saved/)).toBeVisible();
  expect(state()).toEqual(before);
  await act(() => {
    localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: "other" }));
  });
  expect(screen.getByText("Queues", { selector: "summary" })).toBeVisible();
  await act(() => window.dispatchEvent(new StorageEvent("storage", { key: null })));
  expect(screen.getByText(/No saved topics yet/)).toBeVisible();
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  expect(close).toHaveBeenCalledOnce();
});

it("shows unavailable storage and dispatches without memory when Web Locks are missing or rejected", async () => {
  seed();
  const send = vi.fn(async () => "sent");
  const signal = new AbortController().signal;
  locks(undefined);
  const { unmount } = dashboard();
  expect(screen.getByText(/Browser storage is unavailable/)).toBeVisible();
  expect(button("Enable learning memory")).toBeDisabled();
  expect(await dispatchWithMemory(signal, send)).toBe("sent");
  unmount();
  locks(async () => { throw new DOMException("Denied", "SecurityError"); });
  expect(await dispatchWithMemory(signal, send)).toBe("sent");
  expect(send.mock.calls).toEqual([[undefined], [undefined]]);
});

it("rechecks consent when the lock is granted and skips an aborted queued dispatch", async () => {
  const before = seed();
  let grant!: () => void;
  locks((_name: string, _options: unknown, callback: () => void) => new Promise<void>((resolve) => {
    grant = () => { callback(); resolve(); };
  }));
  const send = vi.fn(async () => "sent");
  const controller = new AbortController();
  const pending = dispatchWithMemory(controller.signal, send);
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...before, enabled: false }));
  grant();
  await expect(pending).resolves.toBe("sent");
  expect(send).toHaveBeenCalledWith(undefined);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(before));
  const cancelled = dispatchWithMemory(controller.signal, send);
  controller.abort();
  grant();
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  expect(send).toHaveBeenCalledOnce();
});


function reply() {
  return Response.json({
    mode: "discussion", feedback: "Try removing the oldest item.", hint: null, snippet: null,
    memoryEvent: { id: crypto.randomUUID(), topic: "Trees" },
  }, { headers: { "X-PadhAI-Active-Problem": "true" } });
}

it.each(["pause", "delete", "clear"])("drops a successful in-flight response after %s without losing the tutor reply", async (action) => {
  const before = seed();
  let release!: (value: Response) => void;
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
  render(<CodingTutorWorkspace />);
  fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), { target: { value: "How do queues work?" } });
  fireEvent.click(button("Send message"));
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toHaveProperty("remember", true);
  if (action === "pause") await browserMemory.consent(false);
  else if (action === "delete") await browserMemory.deleteTopic(before.generation, "coding:queues");
  else await browserMemory.clear();
  await act(async () => release(reply()));
  expect(await screen.findByText("Try removing the oldest item.")).toBeVisible();
  expect(state()?.topics.map((topic) => topic.label) ?? []).toEqual(action === "pause" ? ["Queues"] : []);
});

it.each(["edit", "pause", "clear", "storage error", "lock rejection"])("does not attach prepared memory after %s", async (change) => {
  seed();
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(reply());
  const user = userEvent.setup();
  render(<CodingTutorWorkspace />);
  await user.click(button("Learning memory"));
  await user.click(await screen.findByText("Queues", { selector: "summary" }));
  await user.click(button("Prepare resume message"));
  const input = screen.getByRole("textbox", { name: "Your message" });
  expect(input).toHaveValue("Help me revisit Queues. Give me a next step to practice.");
  expect(fetch).not.toHaveBeenCalled();
  if (change === "edit") {
    fireEvent.change(input, { target: { value: "How is a stack different?" } });
    fireEvent.change(input, { target: { value: "Help me revisit Queues. Give me a next step to practice." } });
  } else if (change === "pause") await browserMemory.consent(false);
  else if (change === "clear") await browserMemory.clear();
  else if (change === "storage error") vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Denied", "SecurityError"); });
  else locks(async () => { throw new DOMException("Denied", "SecurityError"); });
  await user.click(button("Send message"));
  expect(await screen.findByText("Try removing the oldest item.")).toBeVisible();
  expect(fetch).toHaveBeenCalledOnce();
  const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
  expect(body).not.toHaveProperty("resume_memory");
  expect(body).not.toHaveProperty("code");
  if (change !== "edit") expect(body).not.toHaveProperty("remember");
});

it("reports a rejected write while preserving a successful tutor response", async () => {
  const before = seed();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
  vi.spyOn(globalThis, "fetch").mockResolvedValue(reply());
  render(<CodingTutorWorkspace />);
  fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), { target: { value: "How do queues work?" } });
  fireEvent.click(button("Send message"));
  expect(await screen.findByText("Try removing the oldest item.")).toBeVisible();
  expect(await screen.findByText(/Learning progress could not be saved/)).toBeVisible();
  expect(state()).toEqual(before);
});

it("moves local memory controls into named Settings and preserves a pause across reloads", async () => {
  const user = userEvent.setup();
  const first = render(<ConversationTutor />);
  const sidebar = within(screen.getByRole("complementary", { name: "PadhAI sidebar" }));
  expect(sidebar.queryByRole("button", { name: /learning memory/i })).toBeNull();
  expect(screen.getByText(/saves topic labels and preferences in this browser by default/i)).toBeVisible();
  await waitFor(() => expect(state()?.enabled).toBe(true));
  const settings = sidebar.getByRole("button", { name: "Settings" });
  expect(settings).toHaveAttribute("aria-haspopup", "dialog");
  settings.focus();
  await user.keyboard("{Enter}");
  const dialog = await screen.findByRole("dialog", { name: "Settings" });
  const privacy = within(dialog).getByRole("region", { name: "Privacy & Personalization" });
  expect(within(dialog).getByRole("region", { name: "Appearance" })).toBeVisible();
  expect(within(dialog).queryByText("Continue learning")).toBeNull();
  expect(within(dialog).queryByText("Teaching preferences for resumed topics")).toBeNull();
  await user.click(within(privacy).getByRole("button", { name: "Privacy and saved data" }));
  const saved = within(screen.getByRole("dialog", { name: "Privacy and saved data" }));
  expect(saved.getByRole("button", { name: "Download saved data" })).toBeVisible();
  await user.click(saved.getByRole("button", { name: "Back to Settings" }));
  const toggle = within(dialog).getByRole("switch", { name: "Personalized learning" });
  expect(toggle).toBeChecked();
  await user.click(toggle);
  await waitFor(() => expect(state().enabled).toBe(false));
  await user.click(within(dialog).getByRole("button", { name: "Close settings" }));
  expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();
  await waitFor(() => expect(settings).toHaveFocus());
  first.unmount();

  render(<ConversationTutor />);
  await user.click(screen.getByRole("button", { name: "Settings" }));
  const reopened = within(await screen.findByRole("dialog", { name: "Settings" }));
  expect(reopened.getByRole("switch", { name: "Personalized learning" })).not.toBeChecked();
  await user.click(reopened.getByRole("button", { name: "Clear saved learning data" }));
  await user.click(reopened.getByRole("button", { name: "Delete all saved data" }));
  await waitFor(() => expect(state()).toMatchObject({ enabled: false, topics: [], preferences: {} }));
});

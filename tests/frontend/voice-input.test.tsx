// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodingTutorWorkspace } from "@/components/learning/CodingTutorWorkspace";
import {
  appendDictation, MAX_DICTATION_CHARS, SPEECH_DURATION_MS, SPEECH_STOP_GRACE_MS, speechConstructor,
  type BrowserSpeechRecognition,
} from "@/lib/frontend/speech-recognition";

class MockSpeech implements BrowserSpeechRecognition {
  static instances: MockSpeech[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  onstart: BrowserSpeechRecognition["onstart"] = null;
  onend: BrowserSpeechRecognition["onend"] = null;
  onerror: BrowserSpeechRecognition["onerror"] = null;
  onresult: BrowserSpeechRecognition["onresult"] = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();

  constructor() {
    MockSpeech.instances.push(this);
  }

  emitResults(...parts: (string | [string])[]) {
    act(() => this.onresult?.({ results: parts.map((part) => ({
      isFinal: typeof part === "string", 0: { transcript: typeof part === "string" ? part : part[0] },
    })) }));
  }
}

const startButton = () => screen.getByRole("button", { name: "Start voice input" });
const draft = () => screen.getByRole("textbox", { name: "Your message" });
const edit = (value: string) => fireEvent.change(draft(), { target: { value } });
const newest = () => MockSpeech.instances.at(-1)!;

function begin() {
  fireEvent.click(startButton());
  const speech = newest();
  act(() => speech.onstart?.());
  return speech;
}

describe("voice input in the tutor composer", () => {
  beforeEach(() => {
    MockSpeech.instances = [];
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("SpeechRecognition", MockSpeech);
    vi.stubGlobal("webkitSpeechRecognition", undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("detects standard and prefixed recognition only on a secure origin, with a typing fallback", () => {
    expect(speechConstructor({ isSecureContext: true, SpeechRecognition: MockSpeech })).toBe(MockSpeech);
    expect(speechConstructor({ isSecureContext: true, webkitSpeechRecognition: MockSpeech })).toBe(MockSpeech);
    expect(speechConstructor({ isSecureContext: false, SpeechRecognition: MockSpeech })).toBeUndefined();
    vi.stubGlobal("SpeechRecognition", undefined);
    render(<CodingTutorWorkspace />);
    expect(screen.getByText(/Voice input is unavailable/)).toBeVisible();
    edit("Typing still works");
    expect(draft()).toHaveValue("Typing still works");
    expect(MockSpeech.instances).toHaveLength(0);
  });

  it("previews and deduplicates cumulative interim and final results, preserving the latest draft", async () => {
    const fetchTutor = vi.spyOn(globalThis, "fetch");
    render(<CodingTutorWorkspace />);
    expect(MockSpeech.instances).toHaveLength(0);
    expect(startButton()).toHaveAccessibleDescription(/browser may send speech/);
    edit("Notes:");
    const user = userEvent.setup();
    startButton().focus();
    await user.keyboard("{Enter}");
    const speech = newest();
    expect(speech.lang).toBe("en-IN");
    expect(screen.getByRole("status")).toHaveTextContent(/Allow access if prompted/);
    act(() => speech.onstart?.());
    expect(screen.getByRole("status")).toHaveTextContent("Listening");
    speech.emitResults(["explain stacks"]);
    expect(screen.getByText("explain stacks")).toBeVisible();
    expect(draft()).toHaveValue("Notes:");
    edit("Updated notes:");
    speech.emitResults("Explain stacks", ["and"]);
    speech.emitResults("Explain stacks", "and queues.");
    fireEvent.click(screen.getByRole("button", { name: "Stop listening" }));
    expect(speech.stop).toHaveBeenCalledOnce();
    act(() => speech.onend?.());
    expect(draft()).toHaveValue("Updated notes: Explain stacks and queues.");
    expect(fetchTutor).not.toHaveBeenCalled();
    edit("An edited question");
    expect(draft()).toHaveValue("An edited question");
  });

  it("uses the prefixed implementation and passes the requested Hindi locale", () => {
    vi.stubGlobal("SpeechRecognition", undefined);
    vi.stubGlobal("webkitSpeechRecognition", MockSpeech);
    render(<CodingTutorWorkspace />);
    fireEvent.change(screen.getByRole("combobox", { name: "Dictation language" }), { target: { value: "hi-IN" } });
    const speech = begin();
    expect(speech.lang).toBe("hi-IN");
    speech.emitResults("स्टैक कैसे काम करता है?", "Bhai, ek example?");
    act(() => speech.onend?.());
    expect(draft()).toHaveValue("स्टैक कैसे काम करता है? Bhai, ek example?");
  });

  it.each([
    ["not-allowed", /access was blocked/], ["audio-capture", /No microphone/],
    ["no-speech", /didn’t catch/], ["network", /couldn’t connect/],
    ["language-not-supported", /language is unavailable/],
  ])("handles %s and supports a manual retry", (error, expected) => {
    render(<CodingTutorWorkspace />);
    const speech = begin();
    act(() => speech.onerror?.({ error }));
    expect(screen.getByRole("status")).toHaveTextContent(expected);
    expect(speech.abort).toHaveBeenCalledOnce();
    expect(begin()).not.toBe(speech);
  });

  it("uses English India for a mixed-language attempt and keeps only finalized words after interruption", () => {
    const fetchTutor = vi.spyOn(globalThis, "fetch");
    render(<CodingTutorWorkspace />);
    edit("Typed");
    fireEvent.change(screen.getByLabelText("Dictation language"), { target: { value: "mixed" } });
    expect(screen.getByText(/Mixed Hindi and English can be misheard/)).toBeVisible();
    const speech = begin();
    expect(speech.lang).toBe("en-IN");
    speech.emitResults("FIFO samjhao", ["unfinished"]);
    const stale = speech.onerror;
    act(() => speech.onerror?.({ error: "network" }));
    expect(draft()).toHaveValue("Typed FIFO samjhao");
    expect(screen.getByRole("status")).toHaveTextContent(/Finalized words were kept/);
    begin();
    act(() => stale?.({ error: "network" }));
    expect(screen.getByRole("status")).toHaveTextContent("Listening");
    expect(fetchTutor).not.toHaveBeenCalled();
  });

  it("handles unexpected end without speech and cancels stale events across retries", () => {
    const view = render(<CodingTutorWorkspace />);
    const speech = begin();
    fireEvent.click(startButton());
    expect(MockSpeech.instances).toHaveLength(1);
    act(() => speech.onend?.());
    expect(screen.getByRole("status")).toHaveTextContent(/didn’t catch/);
    const canceled = begin();
    const lateResult = canceled.onresult;
    const lateEnd = canceled.onend;
    fireEvent.click(screen.getByRole("button", { name: "Cancel voice input" }));
    const current = begin();
    act(() => {
      lateResult?.({ results: [{ isFinal: true, 0: { transcript: "stale" } }] });
      lateEnd?.();
    });
    expect(canceled.abort).toHaveBeenCalledOnce();
    expect(draft()).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("Listening");
    view.unmount();
    expect(current.abort).toHaveBeenCalledOnce();
    expect(current.onresult).toBeNull();
  });

  it("bounds starting, listening, stop, and transcript even if recognizer events never finish", () => {
    vi.useFakeTimers();
    render(<CodingTutorWorkspace />);
    fireEvent.click(startButton());
    const waiting = newest();
    act(() => vi.advanceTimersByTime(SPEECH_DURATION_MS));
    expect(waiting.abort).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent(/didn’t start/);
    const timed = begin();
    act(() => vi.advanceTimersByTime(SPEECH_DURATION_MS));
    expect(timed.stop).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(SPEECH_STOP_GRACE_MS));
    expect(timed.abort).toHaveBeenCalledOnce();

    const long = begin();
    long.emitResults("a".repeat(MAX_DICTATION_CHARS + 12));
    expect(long.stop).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(SPEECH_STOP_GRACE_MS));
    expect(draft()).toHaveValue("a".repeat(MAX_DICTATION_CHARS));
    expect(appendDictation("typed", "😀 xyz", 7)).toBe("typed");
    expect(appendDictation("typed\n", "word", 8)).toBe("typed\nwo");
  });

  it("isolates topic changes and conversation resets and only sends on explicit controls", async () => {
    const tutor = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) => {
      const { action } = JSON.parse(String(options?.body));
      if (action === "reset") return Response.json({ ok: true, reset: true });
      if (action === "get_solution") return Response.json({
        mode: "solution", approach: "Approach", source_code: "pass", explanation: ["Step"],
        dry_run: "Example", time_complexity: "O(1)", space_complexity: "O(1)", edge_cases: ["Empty"],
      });
      return Response.json({ mode: "discussion", feedback: "Next topic", hint: null, snippet: null }, {
        headers: { "X-PadhAI-Active-Problem": "true", "X-PadhAI-Topic-Switched": "true" },
      });
    });
    render(<CodingTutorWorkspace />);
    const first = begin();
    const stale = first.onend;
    first.emitResults("An unsubmitted recording");
    edit("Switch topics to trees");
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await screen.findByText("Next topic");
    act(() => stale?.());
    expect(first.abort).toHaveBeenCalledOnce();
    expect(JSON.parse(tutor.mock.calls[0][1]?.body as string)).toMatchObject({
      action: "discuss", message: "Switch topics to trees",
    });

    fireEvent.click(screen.getByRole("button", { name: "Get Solution" }));
    await screen.findByRole("heading", { name: "Worked solution" });
    const second = begin();
    const resetLate = second.onend;
    second.emitResults("Old conversation");
    fireEvent.click(screen.getByRole("button", { name: "New Conversation" }));
    await waitFor(() => expect(screen.queryByText("Next topic")).not.toBeInTheDocument());
    act(() => resetLate?.());
    expect(second.abort).toHaveBeenCalledOnce();
    expect(draft()).toHaveValue("");
    expect(tutor.mock.calls.map(([, options]) => JSON.parse(options?.body as string).action))
      .toEqual(["discuss", "get_solution", "reset"]);
  });
});

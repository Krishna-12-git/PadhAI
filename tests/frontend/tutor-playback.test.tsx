import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CodingTutorWorkspace } from "@/components/learning/CodingTutorWorkspace";
import { tutorSpeech, MAX_PLAYBACK_CHARS } from "@/components/learning/voice/speech-text";
import type { ConversationEntry } from "@/components/learning/TutorMessage";

class Utterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = "";
  rate = 1;
  onstart?: () => void;
  onend?: () => void;
  onpause?: () => void;
  onresume?: () => void;
  onerror?: () => void;
  constructor(readonly text: string) {}
}

function installSpeech() {
  const en = { name: "India English", voiceURI: "en", lang: "en-IN", localService: true };
  const hi = { name: "Local Hindi", voiceURI: "hi", lang: "hi-IN", localService: true };
  const remote = { ...en, name: "Remote", voiceURI: "remote", localService: false };
  const engine = Object.assign(new EventTarget(), {
    getVoices: vi.fn(() => [en, hi, remote]),
    speak: vi.fn<(utterance: Utterance) => void>(),
    cancel: vi.fn(), pause: vi.fn(), resume: vi.fn(), paused: false,
  });
  vi.stubGlobal("speechSynthesis", engine);
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  return engine;
}
const button = (name: string) => screen.getByRole("button", { name });
async function ask(message: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), { target: { value: message } });
  fireEvent.click(button("Send message"));
}
function tutorResponse(feedback = "Try **one** queue item.", switched = false) {
  return Response.json({ mode: "discussion", feedback, hint: "Start at the front.", snippet: "print(111)" },
    { headers: { "X-PadhAI-Active-Problem": "true", "X-PadhAI-Topic-Switched": String(switched) } });
}
afterEach(() => vi.unstubAllGlobals());

it("speaks only bounded visible prose, omits code and link destinations, and handles Hindi notation", () => {
  const entry: ConversationEntry = {
    id: 1, mode: "discussion", feedback: "# सीमा\n1. **मान** `lo` ≤ `hi` देखें।\n```python\nsecret_code()\n```\n[संदर्भ](https://example.invalid/private)",
    hint: null, snippet: "answer_key = 123",
  };
  const result = tutorSpeech(entry);
  expect(result.lang).toBe("hi-IN");
  expect(result.text).toContain("मान lo से कम या बराबर hi");
  expect(result.text).toContain("कोड संदेश में उपलब्ध है");
  expect(result.text).not.toMatch(/example\.invalid|secret_code|answer_key|\x60|\*|#/u);
  const long = tutorSpeech({ ...entry, feedback: "A😀".repeat(6_000) });
  expect(long.text.length).toBeLessThanOrEqual(MAX_PLAYBACK_CHARS);
  expect(long.text).toContain("Code is available");
  expect(tutorSpeech({ ...entry, feedback: "Open https://example.invalid/private\n~~~\nnever speak this", snippet: null }).text)
    .not.toMatch(/example\.invalid|never speak/);
});

it("plays explicitly, tracks real callbacks, supports voice and speed on restart, and invalidates stale callbacks", async () => {
  const engine = installSpeech();
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, options) =>
    JSON.parse(String(options?.body)).action === "reset" ? Response.json({ ok: true, reset: true }) : tutorResponse());
  const { unmount } = render(<CodingTutorWorkspace />);
  await ask("Explain queues");
  const listen = await screen.findByRole("button", { name: "Listen to tutor reply" });
  expect(engine.speak).not.toHaveBeenCalled();
  fireEvent.click(listen);
  expect(engine.speak).toHaveBeenCalledOnce();
  const first = engine.speak.mock.calls[0][0];
  const stale = first.onend!;
  expect(first.text).not.toContain("111");
  expect(first.voice?.voiceURI).toBe("en");
  expect(screen.getByRole("group", { name: "Tutor audio" })).toHaveTextContent("Starting tutor audio");
  act(() => first.onstart?.());
  fireEvent.click(button("Pause audio"));
  expect(engine.pause).toHaveBeenCalledOnce();
  act(() => first.onpause?.());
  fireEvent.click(button("Resume audio"));
  expect(engine.resume).toHaveBeenCalledOnce();
  act(() => first.onresume?.());
  const config = screen.getByRole("group", { name: "Tutor audio" });
  fireEvent.click(screen.getByText("Audio settings"));
  fireEvent.change(screen.getByLabelText("Playback speed on restart"), { target: { value: "1.25" } });
  fireEvent.change(screen.getByLabelText("Local voice on restart"), { target: { value: "en" } });
  fireEvent.click(button("Restart audio"));
  expect(engine.cancel).toHaveBeenCalledOnce();
  const second = engine.speak.mock.calls[1][0];
  expect(second.rate).toBe(1.25);
  act(() => stale());
  expect(config).toHaveTextContent("Starting tutor audio");
  fireEvent.click(button("Stop audio"));
  expect(config).toHaveTextContent("Tutor audio stopped");
  expect(engine.cancel).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenCalledOnce();
  fireEvent.click(listen);
  fireEvent.click(button("New Conversation"));
  await waitFor(() => expect(screen.queryByRole("group", { name: "Tutor audio" })).toBeNull());
  expect(engine.cancel).toHaveBeenCalledTimes(3);
  unmount();
});

it("uses local Hindi voices, reports unavailable and interrupted playback, and clears audio on topic switches", async () => {
  const engine = installSpeech();
  const fixtures = engine.getVoices();
  engine.getVoices.mockReturnValue([fixtures[0], fixtures[2]]);
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(tutorResponse("कतार में सबसे पहला तत्व देखें।"))
    .mockResolvedValueOnce(tutorResponse("A stack uses the other end.", true));
  render(<CodingTutorWorkspace />);
  await ask("कतार समझाइए");
  fireEvent.click(await screen.findByRole("button", { name: "Listen to tutor reply" }));
  expect(screen.getByText(/No matching local voice/)).toBeVisible();
  expect(engine.speak).not.toHaveBeenCalled();
  engine.getVoices.mockReturnValue(fixtures);
  act(() => engine.dispatchEvent(new Event("voiceschanged")));
  fireEvent.click(button("Restart audio"));
  const utterance = engine.speak.mock.calls[0][0];
  expect(utterance.voice?.voiceURI).toBe("hi");
  act(() => utterance.onerror?.());
  expect(screen.getByText(/audio was interrupted/)).toBeVisible();
  fireEvent.click(button("Restart audio"));
  await ask("Switch topic to stacks");
  await screen.findByText("A stack uses the other end.");
  expect(screen.queryByRole("group", { name: "Tutor audio" })).toBeNull();
});

it("cancels recognition before playback and playback before starting explicit dictation", async () => {
  const engine = installSpeech();
  const stopMic = vi.fn(), startMic = vi.fn();
  class Recognition {
    abort = stopMic;
    start = startMic;
  }
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("SpeechRecognition", Recognition);
  vi.spyOn(globalThis, "fetch").mockResolvedValue(tutorResponse());
  render(<CodingTutorWorkspace />);
  await ask("Explain queues");
  const listen = await screen.findByRole("button", { name: "Listen to tutor reply" });
  const mic = button("Start voice input");
  expect(startMic).not.toHaveBeenCalled();
  fireEvent.click(mic);
  fireEvent.click(listen);
  expect(stopMic).toHaveBeenCalledOnce();
  expect(stopMic.mock.invocationCallOrder[0]).toBeLessThan(engine.speak.mock.invocationCallOrder[0]);
  fireEvent.click(mic);
  expect(engine.cancel.mock.invocationCallOrder[0]).toBeLessThan(startMic.mock.invocationCallOrder[1]);
  expect(startMic).toHaveBeenCalledTimes(2);
});

it("releases the utterance when navigation hides the page or the engine stalls", async () => {
  const engine = installSpeech();
  vi.spyOn(globalThis, "fetch").mockResolvedValue(tutorResponse());
  const { unmount } = render(<CodingTutorWorkspace />);
  await ask("Explain queues");
  const listen = await screen.findByRole("button", { name: "Listen to tutor reply" });
  vi.useFakeTimers();
  try {
    fireEvent.click(listen);
    act(() => vi.advanceTimersByTime(12_001));
    expect(screen.getByText(/audio was interrupted/)).toBeVisible();
    expect(engine.cancel).toHaveBeenCalledOnce();
    fireEvent.click(button("Restart audio"));
    const second = engine.speak.mock.calls.at(-1)![0];
    act(() => second.onstart?.());
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(screen.getByText("Tutor audio stopped.")).toBeVisible();
    expect(engine.cancel).toHaveBeenCalledTimes(2);
    hidden.mockRestore();
    fireEvent.click(listen);
    unmount();
    expect(engine.cancel).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});

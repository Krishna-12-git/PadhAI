import { useCallback, useEffect, useRef, useState } from "react";
import { tutorSpeech } from "./speech-text";
import type { ConversationEntry } from "../TutorMessage";

type Entry = Exclude<ConversationEntry, { mode: "learner" }>;
type State = "starting" | "speaking" | "paused" | "stopped" | "finished" | "error" | "unavailable";
type Playback = { entry: Entry; utterance: SpeechSynthesisUtterance; engine: SpeechSynthesis; timer: ReturnType<typeof setTimeout> };
const voiceMatches = (voice: SpeechSynthesisVoice, lang: string) =>
  voice.localService === true && voice.lang.toLowerCase().split("-")[0] === lang.split("-")[0];

export function useTutorPlayback(cancelDictation: () => void) {
  const active = useRef<Playback | null>(null);
  const [entry, setEntry] = useState<Entry>();
  const [state, setState] = useState<State>("stopped");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speed, setSpeed] = useState(1);
  const [voice, setVoice] = useState("");
  const [supported, setSupported] = useState(false);

  const release = useCallback((cancel: boolean) => {
    const previous = active.current;
    if (!previous) return;
    active.current = null;
    clearTimeout(previous.timer);
    const u = previous.utterance;
    u.onstart = u.onpause = u.onresume = u.onend = u.onerror = null;
    if (cancel) {
      try { previous.engine.cancel(); } catch { /* The system voice may have disconnected. */ }
    }
  }, []);

  useEffect(() => {
    const engine = window.speechSynthesis;
    if (!engine || typeof window.SpeechSynthesisUtterance !== "function") return;
    const refresh = () => {
      setSupported(true);
      try { setVoices(engine.getVoices().filter((candidate) => candidate.localService).slice(0, 100)); }
      catch { setVoices([]); }
    };
    const onHidden = () => {
      if (document.hidden && active.current) { release(true); setState("stopped"); }
    };
    const onPageHide = () => { release(true); setState("stopped"); };
    engine.addEventListener("voiceschanged", refresh);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    const initial = window.setTimeout(refresh, 0);
    return () => {
      window.clearTimeout(initial);
      engine.removeEventListener("voiceschanged", refresh);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      release(true);
    };
  }, [release]);

  const stop = useCallback(() => {
    release(true);
    setState("stopped");
  }, [release]);

  const clear = useCallback(() => {
    stop();
    setEntry(undefined);
  }, [stop]);

  const play = useCallback((message: Entry) => {
    cancelDictation();
    release(true);
    setEntry(message);
    try {
      const engine = window.speechSynthesis;
      if (!engine || typeof SpeechSynthesisUtterance !== "function") { setState("unavailable"); return; }
      const { text, lang } = tutorSpeech(message);
      const matches = engine.getVoices().filter((candidate) => voiceMatches(candidate, lang));
      const selected = matches.find((candidate) => candidate.voiceURI === voice)
        ?? matches.find((candidate) => candidate.lang.toLowerCase() === lang.toLowerCase()) ?? matches[0];
      if (!text || !selected) { setState("unavailable"); return; }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = selected.lang;
      utterance.voice = selected;
      utterance.rate = speed;
      const fail = () => {
        if (active.current?.utterance !== utterance) return;
        release(true);
        setState("error");
      };
      const timer = setTimeout(fail, 12_000);
      active.current = { entry: message, engine, utterance, timer };
      utterance.onstart = () => {
        if (active.current?.utterance !== utterance) return;
        clearTimeout(active.current.timer);
        active.current.timer = setTimeout(fail, 300_000);
        setState("speaking");
      };
      utterance.onpause = () => { if (active.current?.utterance === utterance) setState("paused"); };
      utterance.onresume = () => { if (active.current?.utterance === utterance) setState("speaking"); };
      utterance.onend = () => {
        if (active.current?.utterance !== utterance) return;
        release(false);
        setState("finished");
      };
      utterance.onerror = fail;
      setState("starting");
      if (engine.paused) engine.resume();
      engine.speak(utterance);
    } catch { release(true); setState("error"); }
  }, [cancelDictation, release, speed, voice]);

  function togglePause() {
    const playback = active.current;
    if (!playback) return;
    try {
      if (state === "paused") playback.engine.resume();
      else if (state === "speaking") playback.engine.pause();
    } catch { release(true); setState("error"); }
  }

  const matchingVoices = entry ? voices.filter((candidate) => voiceMatches(candidate, tutorSpeech(entry).lang)) : [];
  return { entry, supported, state, matchingVoices, voice, setVoice, speed, setSpeed, play, stop, clear, togglePause };
}

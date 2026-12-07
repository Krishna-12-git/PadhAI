import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  MAX_DICTATION_CHARS, SPEECH_DURATION_MS, SPEECH_STOP_GRACE_MS,
  speechConstructor, speechError, truncateSpeech,
  type BrowserSpeechRecognition, type SpeechLocale,
} from "@/lib/frontend/speech-recognition";

type Phase = "idle" | "starting" | "listening" | "stopping";
type Session = {
  recognition: BrowserSpeechRecognition;
  phase: Exclude<Phase, "idle">;
  timer?: ReturnType<typeof setTimeout>;
  final: string;
};

function release(session: Session, abort: boolean) {
  clearTimeout(session.timer);
  const { recognition } = session;
  recognition.onstart = recognition.onend = recognition.onerror = recognition.onresult = null;
  if (abort) {
    try { recognition.abort(); } catch { /* Already inactive. */ }
  }
}

export function useSpeechDictation(onFinal: (transcript: string) => void) {
  const active = useRef<Session | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState("");
  const [notice, setNotice] = useState("");

  const discard = useCallback(() => {
    const session = active.current;
    if (!session) return;
    active.current = null;
    release(session, true);
  }, []);

  useLayoutEffect(() => discard, [discard]);

  const cancel = useCallback(() => {
    if (!active.current) return;
    discard();
    setPhase("idle");
    setPreview("");
    setNotice("Voice input canceled.");
  }, [discard]);

  function finish(session: Session, abort: boolean, error?: string) {
    if (active.current !== session) return;
    active.current = null;
    release(session, abort);
    setPhase("idle");
    setPreview("");
    if (error) setNotice(error);
    else if (session.final) {
      setNotice("Dictation finished. Review your message before sending.");
      onFinal(session.final);
    } else setNotice(speechError("no-speech"));
  }

  function stop() {
    const session = active.current;
    if (!session || session.phase === "stopping") return;
    if (session.phase === "starting") {
      cancel();
      return;
    }
    session.phase = "stopping";
    setPhase("stopping");
    clearTimeout(session.timer);
    session.timer = setTimeout(() => finish(session, true), SPEECH_STOP_GRACE_MS);
    try { session.recognition.stop(); } catch { finish(session, true); }
  }

  function start(locale: SpeechLocale) {
    if (active.current) return;
    const Recognition = speechConstructor();
    if (!Recognition) return;
    let recognition: BrowserSpeechRecognition;
    try {
      recognition = new Recognition();
      recognition.lang = locale;
      recognition.continuous = true;
      recognition.interimResults = true;
    } catch {
      setNotice(speechError("unavailable"));
      return;
    }

    const session: Session = { recognition, phase: "starting", final: "" };
    active.current = session;
    setPreview("");
    setNotice("");
    setPhase("starting");
    recognition.onstart = () => {
      if (active.current !== session || session.phase !== "starting") return;
      session.phase = "listening";
      setPhase("listening");
    };
    recognition.onresult = ({ results }) => {
      if (active.current !== session) return;
      let final = "";
      let interim = "";
      // Each event carries the cumulative results. Rebuild instead of appending replacements.
      for (let i = 0; i < Math.min(results.length, 128); i++) {
        const result = results[i];
        const text = result?.[0]?.transcript.slice(0, MAX_DICTATION_CHARS).trim();
        if (!text) continue;
        if (result.isFinal) final = truncateSpeech(final ? final + " " + text : text, MAX_DICTATION_CHARS);
        else interim = truncateSpeech(interim ? interim + " " + text : text, MAX_DICTATION_CHARS);
        if (final.length >= MAX_DICTATION_CHARS) break;
      }
      session.final = final;
      setPreview(truncateSpeech([final, interim].filter(Boolean).join(" "), MAX_DICTATION_CHARS));
      if (final.length >= MAX_DICTATION_CHARS || results.length >= 128) stop();
    };
    recognition.onerror = ({ error }) => {
      if (active.current !== session) return;
      if (session.final && (error === "network" || error === "aborted")) {
        finish(session, true);
        setNotice("Dictation was interrupted. Finalized words were kept. Review your message before sending.");
      } else finish(session, true, speechError(error));
    };
    recognition.onend = () => finish(session, false);
    session.timer = setTimeout(() => {
      if (active.current !== session) return;
      if (session.phase === "starting") {
        finish(session, true, "Speech input didn’t start. Check microphone permissions and try again.");
      } else stop();
    }, SPEECH_DURATION_MS);
    try {
      recognition.start();
    } catch (error) {
      finish(session, true, speechError(error instanceof DOMException && error.name === "NotAllowedError" ? "not-allowed" : "unavailable"));
    }
  }

  return { phase, preview, notice, start, stop, cancel };
}

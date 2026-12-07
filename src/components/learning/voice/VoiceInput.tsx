import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { speechConstructor, type SpeechLocale } from "@/lib/frontend/speech-recognition";
import { useSpeechDictation } from "./useSpeechDictation";

const subscribe = () => () => {};
const browserSupportsSpeech = () => Boolean(speechConstructor());
const serverSupportsSpeech = () => false;
const CONTROL = "min-h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold hover:border-[var(--accent-lavender)] disabled:opacity-45";

export function VoiceInput({ ref, disabled, hideOnMobile, onFinal, onBeforeStart }: {
  ref: Ref<() => void>;
  disabled: boolean;
  hideOnMobile: boolean;
  onBeforeStart?: () => void;
  onFinal: (transcript: string) => void;
}) {
  const supported = useSyncExternalStore(subscribe, browserSupportsSpeech, serverSupportsSpeech);
  const [locale, setLocale] = useState<SpeechLocale | "mixed">("en-IN");
  const { phase, preview, notice, start, stop, cancel } = useSpeechDictation(onFinal);
  const privacy = useId();
  const active = phase !== "idle";
  const startButton = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => cancel, [cancel]);

  useLayoutEffect(() => {
    if (disabled) cancel();
    if (!hideOnMobile || !window.matchMedia) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const onChange = () => { if (!desktop.matches) cancel(); };
    onChange();
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, [disabled, hideOnMobile, cancel]);

  if (!supported) return <p className="text-xs text-[var(--text-secondary)]">
    Voice input is unavailable here. You can still type your message or use your device keyboard’s dictation.
  </p>;

  return <div className="min-w-0 space-y-2" role="group" aria-label="Voice input">
    <p id={privacy} className="text-xs text-[var(--text-secondary)]">
      Your browser may send speech to its recognition service. Review the text before sending.
    </p>
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Dictation language" value={locale} disabled={active || disabled}
        className={CONTROL} onChange={(event) => setLocale(event.target.value as SpeechLocale | "mixed")}>
        <option value="en-IN">English (India)</option>
        <option value="hi-IN">हिन्दी (भारत)</option>
        <option value="mixed">Hinglish attempt (English India)</option>
      </select>
      <button type="button" className={`${CONTROL} aria-disabled:opacity-45`} ref={startButton} aria-describedby={privacy}
        disabled={disabled} aria-disabled={active || undefined} onClick={() => { if (!active) { onBeforeStart?.(); start(locale === "mixed" ? "en-IN" : locale); } }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
          className="me-1 inline size-4 align-text-bottom">
          <rect x="9" y="3" width="6" height="12" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6" />
        </svg>
        Start voice input
      </button>
      {active && <>
        <button type="button" className={CONTROL} disabled={phase !== "listening"} onClick={() => { stop(); startButton.current?.focus(); }}>Stop listening</button>
        <button type="button" className={CONTROL} onClick={() => { cancel(); startButton.current?.focus(); }}>Cancel voice input</button>
      </>}
    </div>
    <p role="status" className="empty:hidden text-sm text-[var(--text-secondary)]">
      {phase === "starting" ? "Starting microphone. Allow access if prompted."
        : phase === "listening" ? "Listening…"
          : phase === "stopping" ? "Finishing dictation…" : notice}
    </p>
    {locale === "mixed" && <p className="text-xs text-[var(--text-secondary)]">Uses English (India). Mixed Hindi and English can be misheard or written differently.</p>}
    {preview && <p dir="auto" className="max-h-24 overflow-auto break-words rounded-xl bg-[var(--bg-page)] p-2 text-sm">
      <span className="sr-only">Dictation preview </span>{preview}
    </p>}
  </div>;
}

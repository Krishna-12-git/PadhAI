"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { InteractiveArrayTiles } from "@/components/learning/InteractiveArrayTiles";
import {
  BINARY_SEARCH_EXECUTION_FRAMES,
  EXECUTION_LANGUAGE_ORDER,
  EXECUTION_LANGUAGES,
  getActiveLineForLanguage,
  type ExecutionLanguageId,
} from "@/lib/shared/execution-frames";
import {
  tokenizeCodeLine,
  type SyntaxTokenKind,
} from "@/lib/shared/syntax-highlight";

interface ExecutionLabStageProps {
  onContinueToReflection: () => void;
  onBackToGuidance: () => void;
}

const SPEED_OPTIONS = [
  { label: "0.5x", ms: 1900 },
  { label: "1x", ms: 1050 },
  { label: "1.5x", ms: 700 },
  { label: "2x", ms: 460 },
] as const;

const LANG_STORAGE_KEY = "mindbridge-execution-lang";
const LANG_EVENT = "mindbridge-execution-lang-change";

function isExecutionLanguageId(value: string | null): value is ExecutionLanguageId {
  return (
    value === "c" ||
    value === "cpp" ||
    value === "java" ||
    value === "python" ||
    value === "javascript"
  );
}

function subscribeLanguage(callback: () => void): () => void {
  window.addEventListener(LANG_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(LANG_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientLanguageSnapshot(): ExecutionLanguageId {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (isExecutionLanguageId(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  return "python";
}

function getServerLanguageSnapshot(): ExecutionLanguageId {
  return "python";
}

const TOKEN_CLASSES: Record<SyntaxTokenKind, string> = {
  keyword: "text-[#C4B5FD] font-semibold",
  type: "text-[#93C5FD]",
  builtin: "text-[#FDE7B0]",
  number: "text-[#F3D5E8]",
  operator: "text-[#A7F3D0]",
  plain: "text-[#F8F7F2]/90",
};

function LanguageIcon({ id }: { id: ExecutionLanguageId }) {
  switch (id) {
    case "c":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/20 font-mono text-[10px] font-extrabold text-sky-400"
        >
          C
        </span>
      );
    case "cpp":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-indigo-500/20 font-mono text-[9px] font-extrabold text-indigo-300"
        >
          C++
        </span>
      );
    case "java":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className="h-4 w-4 text-amber-400"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 9h9v3.5a3.5 3.5 0 0 1-3.5 3.5h-2A3.5 3.5 0 0 1 4 12.5V9Zm9 0h1.5a2 2 0 0 1 0 4H13M7 4.5c0 1.2 1.5 1.5 1.5 2.7M10 4c0 1.2 1.5 1.5 1.5 2.7"
          />
        </svg>
      );
    case "python":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          className="h-4 w-4"
        >
          <path
            d="M9.8 2.5c-2.8 0-2.6 1.2-2.6 1.2v1.3h2.7v.4H6.1S3.5 5.1 3.5 8c0 2.9 2.2 2.8 2.2 2.8h1.3V9.5s-.1-1.8 1.8-1.8h2.9s1.6 0 1.6-1.6V3.9s.2-1.4-3.5-1.4Zm-1.4.8a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2Z"
            fill="#60A5FA"
          />
          <path
            d="M10.2 17.5c2.8 0 2.6-1.2 2.6-1.2V15h-2.7v-.4h3.8s2.6.3 2.6-2.6c0-2.9-2.2-2.8-2.2-2.8H13v1.3s.1 1.8-1.8 1.8H8.3s-1.6 0-1.6 1.6v2.2s-.2 1.4 3.5 1.4Zm1.4-.8a.6.6 0 1 1 0-1.2.6.6 0 0 1 0 1.2Z"
            fill="#FDE7B0"
          />
        </svg>
      );
    case "javascript":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#FDE7B0] font-mono text-[10px] font-extrabold text-[#111111]"
        >
          JS
        </span>
      );
  }
}

export function ExecutionLabStage({
  onContinueToReflection,
  onBackToGuidance,
}: ExecutionLabStageProps) {
  const language = useSyncExternalStore(
    subscribeLanguage,
    getClientLanguageSnapshot,
    getServerLanguageSnapshot
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(1050);
  const [copied, setCopied] = useState(false);

  const totalSteps = BINARY_SEARCH_EXECUTION_FRAMES.length;
  const frame =
    BINARY_SEARCH_EXECUTION_FRAMES[stepIndex] ??
    BINARY_SEARCH_EXECUTION_FRAMES[0];

  const langSpec = EXECUTION_LANGUAGES[language];
  const activeLine = getActiveLineForLanguage(language, frame);
  const tokenizedLines = useMemo(
    () =>
      langSpec.lines.map((line) => ({
        ...line,
        tokens: tokenizeCodeLine(line.code, language),
      })),
    [langSpec, language]
  );

  useEffect(() => {
    if (!isPlaying) return;

    if (stepIndex >= totalSteps - 1) {
      const stopTimer = setTimeout(() => setIsPlaying(false), 0);
      return () => clearTimeout(stopTimer);
    }

    const timer = setTimeout(() => {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }, speedMs);

    return () => clearTimeout(timer);
  }, [isPlaying, stepIndex, totalSteps, speedMs]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  function handleSelectLanguage(nextLanguage: ExecutionLanguageId) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, nextLanguage);
    } catch {
      // Ignore storage failures.
    }
    setCopied(false);
    window.dispatchEvent(new Event(LANG_EVENT));
  }

  async function handleCopyCode() {
    const codeText = langSpec.lines.map((line) => line.code).join("\n");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeText);
        setCopied(true);
        return;
      }
    } catch {
      // Fall back to temporary textarea copy below.
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = codeText;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(ok);
    } catch {
      setCopied(false);
    }
  }

  function handleFirst() {
    setIsPlaying(false);
    setStepIndex(0);
  }

  function handlePrev() {
    setIsPlaying(false);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }

  function handleNext() {
    setIsPlaying(false);
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  }

  function handleRestart() {
    setIsPlaying(false);
    setStepIndex(0);
  }

  function handleTogglePlay() {
    if (stepIndex >= totalSteps - 1) {
      setStepIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  }

  const variables = [
    { name: "target", value: "31", key: "target" },
    {
      name: "low",
      value: frame.low !== null ? String(frame.low) : "unset",
      key: "low",
    },
    {
      name: "high",
      value: frame.high !== null ? String(frame.high) : "unset",
      key: "high",
    },
    {
      name: "mid",
      value: frame.mid !== null ? String(frame.mid) : "unset",
      key: "mid",
    },
    {
      name: "arr[mid]",
      value:
        frame.inspectedValue !== null ? String(frame.inspectedValue) : "—",
      key: "arr[mid]",
    },
    {
      name: "comparisons",
      value: String(frame.comparisonsCount),
      key: "comparisons",
    },
    {
      name: "return",
      value:
        frame.foundIndex !== null && frame.action === "returnFound" ? "5" : "—",
      key: "return",
    },
  ];

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-lavender-strong)]">
            Stage 4 · Interactive Execution Lab
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Watch Binary Search execute.
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToGuidance}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)]"
          >
            ← Back to Guidance
          </button>
          <button
            type="button"
            onClick={onContinueToReflection}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-[var(--cta-bg)] px-5 py-2 text-xs font-semibold text-[var(--cta-text)] transition-transform hover:-translate-y-0.5"
          >
            Continue to Reflection →
          </button>
        </div>
      </div>

      {/* Compact Language Selector Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Select programming language"
          className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-sm"
        >
          {EXECUTION_LANGUAGE_ORDER.map((langId) => {
            const spec = EXECUTION_LANGUAGES[langId];
            const isSelected = language === langId;
            return (
              <button
                key={langId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectLanguage(langId)}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  isSelected
                    ? "bg-[var(--cta-bg)] text-[var(--cta-text)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]"
                }`}
              >
                <LanguageIcon id={langId} />
                <span>{spec.label}</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono text-xs text-[var(--text-muted)]">
          Shared execution state · switches preserve Step {stepIndex + 1}
        </span>
      </div>

      {/* Main Split Execution Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Multi-language Code Editor + Step Explanation */}
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <article className="overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-code)] text-[#F8F7F2] shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                <LanguageIcon id={language} />
                <span className="font-mono font-semibold text-[#C4B5FD]">
                  {langSpec.filename}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-white/60">
                  Line {activeLine}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  aria-label={`Copy ${langSpec.label} code`}
                  className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:border-[#A78BFA] hover:bg-white/15"
                >
                  {copied ? "Copied ✓" : "Copy Code"}
                </button>
                <span className="sr-only" role="status" aria-live="polite">
                  {copied ? `${langSpec.label} code copied to clipboard.` : ""}
                </span>
              </div>
            </div>

            <pre
              aria-label={`${langSpec.label} Binary Search code with active execution line`}
              className="overflow-x-auto py-3 font-mono text-xs leading-6 sm:text-[13px]"
            >
              <code>
                {tokenizedLines.map((line) => {
                  const isActive = line.lineNumber === activeLine;
                  return (
                    <div
                      key={`${language}-${line.lineNumber}`}
                      className={`flex items-center gap-3 px-4 transition-colors duration-150 ${
                        isActive
                          ? "border-l-4 border-[#A78BFA] bg-[#A78BFA]/20 text-white"
                          : "border-l-4 border-transparent"
                      }`}
                    >
                      <span className="w-5 shrink-0 select-none text-right text-[11px] text-white/40">
                        {line.lineNumber}
                      </span>
                      <span
                        aria-hidden="true"
                        className="w-3 shrink-0 text-[10px] text-[#FDE7B0]"
                      >
                        {isActive ? "▶" : ""}
                      </span>
                      <span className="whitespace-pre">
                        {line.tokens.map((tok, idx) => (
                          <span key={idx} className={TOKEN_CLASSES[tok.kind]}>
                            {tok.text}
                          </span>
                        ))}
                      </span>
                    </div>
                  );
                })}
              </code>
            </pre>
          </article>

          {/* Current Step Explanation Card */}
          <article
            className="editorial-card rounded-3xl p-5"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="rounded-full px-3 py-1 font-mono text-xs font-bold text-[var(--text-primary)]"
                style={{ backgroundColor: "var(--accent-yellow)" }}
              >
                Step {stepIndex + 1} / {totalSteps}
              </span>
              <span className="font-mono text-xs font-semibold text-[var(--accent-lavender-strong)]">
                {frame.comparison}
              </span>
            </div>

            <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">
              {frame.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {frame.explanation}
            </p>
          </article>
        </div>

        {/* Right: Array Visualization + Live Variables + Playback Controls */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          <InteractiveArrayTiles
            mode="execution"
            low={frame.low}
            high={frame.high}
            mid={frame.mid}
            foundIndex={frame.foundIndex}
          />

          {/* Live Variable Tracker */}
          <article className="editorial-card rounded-3xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Live Variable Frame
              </h2>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                O(log n) time · O(1) space
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {variables.map((v) => {
                const isChanged = frame.changedVars.includes(v.key);
                return (
                  <div
                    key={v.name}
                    className={`rounded-2xl border p-3 transition-all duration-200 ${
                      isChanged
                        ? "border-[var(--accent-lavender)] bg-[var(--accent-lavender-soft)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]"
                    }`}
                  >
                    <dt className="font-mono text-[11px] font-medium text-[var(--text-muted)]">
                      {v.name}
                    </dt>
                    <dd className="mt-1 font-mono text-base font-extrabold text-[var(--text-primary)]">
                      {v.value}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </article>

          {/* Playback & Timeline Controls */}
          <article className="editorial-card rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleFirst}
                  disabled={stepIndex === 0}
                  aria-label="First step"
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ⏮ First
                </button>
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={stepIndex === 0}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-[var(--cta-bg)] px-5 py-1.5 text-xs font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)]"
                >
                  {isPlaying
                    ? "❚❚ Pause"
                    : stepIndex >= totalSteps - 1
                      ? "▶ Replay"
                      : "▶ Play"}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={stepIndex >= totalSteps - 1}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next →
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)]"
                >
                  ↺ Restart
                </button>
              </div>

              {/* Speed Selector */}
              <div
                role="group"
                aria-label="Playback speed"
                className="flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-1"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={speedMs === opt.ms}
                    onClick={() => setSpeedMs(opt.ms)}
                    className={`cursor-pointer rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      speedMs === opt.ms
                        ? "bg-[var(--cta-bg)] text-[var(--cta-text)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Timeline Scrubber */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <label htmlFor="execution-timeline" className="font-medium">
                  Execution Timeline
                </label>
                <span className="font-mono">
                  Frame {stepIndex + 1} of {totalSteps}
                </span>
              </div>
              <input
                id="execution-timeline"
                type="range"
                min={0}
                max={totalSteps - 1}
                value={stepIndex}
                onChange={(event) => {
                  setIsPlaying(false);
                  setStepIndex(Number(event.target.value));
                }}
                className="h-2 w-full cursor-pointer accent-[#8B5CF6]"
              />
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

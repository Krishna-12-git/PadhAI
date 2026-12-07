"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  ExecutionCodePanel,
  ExecutionLanguageSelector,
} from "@/components/learning/execution/ExecutionCodePanel";
import { ExecutionControlsPanel } from "@/components/learning/execution/ExecutionControlsPanel";
import { InteractiveArrayTiles } from "@/components/learning/InteractiveArrayTiles";
import {
  readLocalStorageValue,
  subscribeLocalStorageEvent,
  writeLocalStorageValue,
} from "@/lib/frontend/local-storage-store";
import {
  BINARY_SEARCH_EXECUTION_FRAMES,
  EXECUTION_LANGUAGES,
  getActiveLineForLanguage,
  type ExecutionLanguageId,
} from "@/lib/shared/execution-frames";

interface ExecutionLabStageProps {
  backLabel?: string;
  onContinueToReflection?: () => void;
  onBackToGuidance: () => void;
}

const LANG_STORAGE_KEY = "mindbridge-execution-lang";
const LANG_EVENT = "mindbridge-execution-lang-change";

function isExecutionLanguageId(
  value: string | null
): value is ExecutionLanguageId {
  return (
    value === "c" ||
    value === "cpp" ||
    value === "java" ||
    value === "python" ||
    value === "javascript"
  );
}

function subscribeLanguage(callback: () => void): () => void {
  return subscribeLocalStorageEvent(LANG_EVENT, callback);
}

function getClientLanguageSnapshot(): ExecutionLanguageId {
  return readLocalStorageValue<ExecutionLanguageId>(
    LANG_STORAGE_KEY,
    "python",
    isExecutionLanguageId
  );
}

function getServerLanguageSnapshot(): ExecutionLanguageId {
  return "python";
}

export function ExecutionLabStage({
  backLabel,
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

  const handleSelectLanguage = useCallback(
    (nextLanguage: ExecutionLanguageId) => {
      setCopied(false);
      writeLocalStorageValue(LANG_STORAGE_KEY, LANG_EVENT, nextLanguage);
    },
    []
  );

  const handleCopyCode = useCallback(async () => {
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
  }, [langSpec]);

  const handleResetToFirst = useCallback(() => {
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  const handlePrev = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleNext = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
  }, [totalSteps]);

  const handleTogglePlay = useCallback(() => {
    if (stepIndex >= totalSteps - 1) {
      setStepIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  }, [stepIndex, totalSteps]);

  const handleScrubTimeline = useCallback((nextStep: number) => {
    setIsPlaying(false);
    setStepIndex(nextStep);
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-lavender-strong)]">
            {onContinueToReflection ? "Stage 4 · Scripted Binary Search Lab" : "Scripted Binary Search Lab"}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Explore Binary Search step by step.
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Follow a scripted trace of the practice problem. The lab does not run submitted code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToGuidance}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)]"
          >
            ← {backLabel ?? (onContinueToReflection ? "Back to Guidance" : "Back to Conversation")}
          </button>
          {onContinueToReflection && <button
            type="button"
            onClick={onContinueToReflection}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-[var(--cta-bg)] px-5 py-2 text-xs font-semibold text-[var(--cta-text)] transition-transform hover:-translate-y-0.5"
          >
            Continue to Reflection →
          </button>}
        </div>
      </div>

      <ExecutionLanguageSelector
        selectedLanguage={language}
        stepNumber={stepIndex + 1}
        onSelectLanguage={handleSelectLanguage}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="min-w-0 space-y-5 lg:col-span-5">
          <ExecutionCodePanel
            language={language}
            langSpec={langSpec}
            activeLine={activeLine}
            copied={copied}
            onCopyCode={() => void handleCopyCode()}
          />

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

        <div className="min-w-0 space-y-5 lg:col-span-7">
          <InteractiveArrayTiles
            mode="execution"
            low={frame.low}
            high={frame.high}
            mid={frame.mid}
            foundIndex={frame.foundIndex}
          />

          <ExecutionControlsPanel
            frame={frame}
            stepIndex={stepIndex}
            totalSteps={totalSteps}
            isPlaying={isPlaying}
            speedMs={speedMs}
            onResetToFirst={handleResetToFirst}
            onPrev={handlePrev}
            onNext={handleNext}
            onTogglePlay={handleTogglePlay}
            onSelectSpeed={setSpeedMs}
            onScrubTimeline={handleScrubTimeline}
          />
        </div>
      </div>
    </section>
  );
}

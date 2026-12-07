"use client";

import { memo } from "react";
import { BINARY_SEARCH_LESSON } from "@/lib/shared/constants";
import type { ExecutionFrame } from "@/lib/shared/execution-frames";

export const SPEED_OPTIONS = [
  { label: "0.5x", ms: 1900 },
  { label: "1x", ms: 1050 },
  { label: "1.5x", ms: 700 },
  { label: "2x", ms: 460 },
] as const;

interface ExecutionControlsPanelProps {
  frame: ExecutionFrame;
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  speedMs: number;
  onResetToFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onSelectSpeed: (ms: number) => void;
  onScrubTimeline: (step: number) => void;
}

export const ExecutionControlsPanel = memo(function ExecutionControlsPanel({
  frame,
  stepIndex,
  totalSteps,
  isPlaying,
  speedMs,
  onResetToFirst,
  onPrev,
  onNext,
  onTogglePlay,
  onSelectSpeed,
  onScrubTimeline,
}: ExecutionControlsPanelProps) {
  const variables = [
    { name: "target", value: String(BINARY_SEARCH_LESSON.target), key: "target" },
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
        frame.foundIndex !== null && frame.action === "returnFound"
          ? String(frame.foundIndex)
          : "—",
      key: "return",
    },
  ];

  return (
    <>
      {/* Live Variable Tracker */}
      <article className="editorial-card rounded-3xl p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Illustrated Variables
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
              onClick={onResetToFirst}
              disabled={stepIndex === 0}
              aria-label="First step"
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              ⏮ First
            </button>
            <button
              type="button"
              onClick={onPrev}
              disabled={stepIndex === 0}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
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
              onClick={onNext}
              disabled={stepIndex >= totalSteps - 1}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
            <button
              type="button"
              onClick={onResetToFirst}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)]"
            >
              ↺ Restart
            </button>
          </div>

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
                onClick={() => onSelectSpeed(opt.ms)}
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

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <label htmlFor="execution-timeline" className="font-medium">
              Walkthrough Timeline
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
            onChange={(event) => onScrubTimeline(Number(event.target.value))}
            className="h-2 w-full cursor-pointer accent-[#8B5CF6]"
          />
        </div>
      </article>
    </>
  );
});

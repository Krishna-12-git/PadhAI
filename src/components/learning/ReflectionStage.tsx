"use client";

import type { RunSummaryData, UnderstandingLabel } from "@/types/learning";

interface ReflectionStageProps {
  summary: RunSummaryData;
  learnerTurns: number;
  hintsUsed: number;
  onReplayExecution: () => void;
  onStartNewRun: () => void;
}

const LABEL_BG: Record<UnderstandingLabel, string> = {
  "Demonstrated Understanding": "var(--accent-mint)",
  Developing: "var(--accent-lavender-soft)",
  "Getting Started": "var(--accent-yellow)",
};

export function ReflectionStage({
  summary,
  learnerTurns,
  hintsUsed,
  onReplayExecution,
  onStartNewRun,
}: ReflectionStageProps) {
  return (
    <section className="hero-wash mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="animate-fade-up relative overflow-hidden rounded-[32px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-7 shadow-xl shadow-black/5 sm:p-10">
        {/* Abstract decorative stars & orb */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          fill="none"
          className="pointer-events-none absolute -right-4 -top-4 h-28 w-28 text-[var(--accent-lavender)] opacity-45"
        >
          <path
            d="M60 12 C 63 40, 80 57, 108 60 C 80 63, 63 80, 60 108 C 57 80, 40 63, 12 60 C 40 57, 57 40, 60 12 Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="24" cy="24" r="6" fill="var(--accent-yellow)" />
        </svg>

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-lavender-strong)]">
              Stage 5 · Reflection
            </span>
            <span
              className="rounded-full border border-[var(--border-hairline)] px-4 py-1 text-xs font-bold text-[var(--text-primary)]"
              style={{ backgroundColor: LABEL_BG[summary.label] }}
            >
              {summary.label}
            </span>
          </div>

          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              Session complete.
            </h1>
            <p className="mt-2 font-mono text-xs text-[var(--text-muted)]">
              Completed in {learnerTurns}/3 turn(s) · {hintsUsed}/2 hint(s) used
            </p>
          </div>

          <div className="space-y-4 text-sm">
            <div
              className="rounded-2xl border border-[var(--border-hairline)] p-4"
              style={{ backgroundColor: "var(--accent-mint)" }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                What You Understood
              </h2>
              <p className="mt-1.5 leading-relaxed text-[var(--text-primary)]">
                {summary.understood}
              </p>
            </div>

            <div
              className="rounded-2xl border border-[var(--border-hairline)] p-4"
              style={{ backgroundColor: "var(--accent-pink)" }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Area for Improvement
              </h2>
              <p className="mt-1.5 leading-relaxed text-[var(--text-primary)]">
                {summary.gap}
              </p>
            </div>

            <div
              className="rounded-2xl border border-[var(--border-hairline)] p-4"
              style={{ backgroundColor: "var(--accent-yellow)" }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Next Learning Step
              </h2>
              <p className="mt-1.5 leading-relaxed text-[var(--text-primary)]">
                {summary.recommendation}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onStartNewRun}
              className="inline-flex min-h-12 cursor-pointer items-center rounded-full bg-[var(--cta-bg)] px-7 py-3 text-sm font-semibold text-[var(--cta-text)] transition-transform hover:-translate-y-0.5 hover:bg-[var(--cta-hover)]"
            >
              Start New Run
            </button>
            <button
              type="button"
              onClick={onReplayExecution}
              className="inline-flex min-h-12 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lavender)]"
            >
              Replay Execution
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

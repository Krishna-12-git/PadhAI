"use client";

import { memo } from "react";
import { LandingHeroIllustration } from "@/components/landing/LandingHeroIllustration";

interface LandingStageProps {
  onStartLearning: () => void;
  hasStartedRun: boolean;
}

const EXPERIENCE_PILLARS = [
  {
    id: "think",
    number: "01",
    title: "Think independently",
    description:
      "Inspect sorted arrays, test midpoint hypotheses, and articulate pointer updates before seeing any answer.",
    bgVar: "var(--accent-yellow)",
    archClass: "rounded-t-[84px] rounded-b-2xl",
  },
  {
    id: "ai",
    number: "02",
    title: "Learn with AI",
    description:
      "Receive grounded Socratic feedback, misconception diagnostics, and up to two progressive hints.",
    bgVar: "var(--accent-pink)",
    archClass: "rounded-tl-[84px] rounded-tr-2xl rounded-b-2xl",
  },
  {
    id: "visualize",
    number: "03",
    title: "Visualize execution",
    description:
      "Step line-by-line through Binary Search execution in 5 languages with live variables and animated pointers.",
    bgVar: "var(--accent-mint)",
    archClass: "rounded-tr-[84px] rounded-tl-2xl rounded-b-2xl",
  },
] as const;

export const LandingStage = memo(function LandingStage({
  onStartLearning,
  hasStartedRun,
}: LandingStageProps) {
  function scrollToHowItWorks() {
    const el = document.getElementById("how-it-works");
    el?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="hero-wash">
      {/* Editorial Hero */}
      <section className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-14">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="space-y-6 lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1 text-xs font-semibold tracking-wide text-[var(--text-secondary)]">
              <span className="font-bold text-[var(--text-primary)]">
                Padh<span style={{ color: "var(--wordmark-ai)" }}>AI</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Adaptive AI Tutor</span>
            </p>

            <div className="relative inline-block">
              <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.5rem]">
                <span className="inline-flex items-start gap-2">
                  <span>Learn differently.</span>
                  <span
                    aria-hidden="true"
                    className="-mt-1 text-3xl font-black text-[var(--accent-lavender)] sm:text-4xl"
                  >
                    ✳
                  </span>
                </span>
                <br />
                <span>Think</span>
                <br />
                <span className="relative mt-1 inline-block text-[var(--accent-lavender-strong)]">
                  <span>independently.</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 280 68"
                    fill="none"
                    className="pointer-events-none absolute -inset-x-4 -inset-y-2 h-[calc(100%+16px)] w-[calc(100%+32px)]"
                  >
                    <ellipse
                      cx="140"
                      cy="34"
                      rx="132"
                      ry="24"
                      transform="rotate(-2.5 140 34)"
                      stroke="var(--accent-lavender)"
                      strokeWidth="2.2"
                    />
                  </svg>
                </span>
              </h1>
            </div>

            <p className="max-w-lg text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              An adaptive AI tutor that guides your thinking, speaks your
              language, and turns complex concepts into meaningful
              understanding.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={onStartLearning}
                className="inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-full bg-[var(--cta-bg)] px-7 py-3 text-sm font-semibold text-[var(--cta-text)] shadow-lg shadow-black/10 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--cta-hover)]"
              >
                <span>
                  {hasStartedRun ? "Continue Learning →" : "Start Learning →"}
                </span>
              </button>

              <button
                type="button"
                onClick={scrollToHowItWorks}
                aria-label="Scroll to How it works"
                className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] transition-transform duration-200 hover:translate-y-0.5 hover:border-[var(--accent-lavender)]"
              >
                ↓
              </button>
            </div>

            <p className="text-xs font-medium tracking-wide text-[var(--text-muted)]">
              Personalized guidance · Multilingual learning · Interactive
              visualization
            </p>
          </div>

          <div className="lg:col-span-6">
            <LandingHeroIllustration />
          </div>
        </div>
      </section>

      {/* Three Learning Experiences (UI.school arch cards) */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="mx-auto max-w-6xl px-5 pb-20 pt-6 sm:px-8"
      >
        <div className="mb-10 flex items-center gap-4">
          <h2
            id="how-it-works-heading"
            className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl"
          >
            How You&apos;ll Learn
          </h2>
          <span
            aria-hidden="true"
            className="h-[2px] w-16 rounded-full bg-[var(--text-primary)]"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 32 32"
            fill="none"
            className="ml-auto hidden h-8 w-8 text-[var(--text-muted)] sm:block"
          >
            <path
              d="M16 2 C17 11, 21 15, 30 16 C21 17, 17 21, 16 30 C15 21, 11 17, 2 16 C11 15, 15 11, 16 2 Z"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          </svg>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {EXPERIENCE_PILLARS.map((pillar) => (
            <article
              key={pillar.id}
              className={`group relative flex min-h-[250px] flex-col justify-between border border-[var(--border-hairline)] p-7 transition-transform duration-200 hover:-translate-y-1 ${pillar.archClass}`}
              style={{ backgroundColor: pillar.bgVar }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold tracking-widest text-[var(--text-secondary)]">
                  {pillar.number}
                </span>
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/80 text-xs font-bold text-[var(--text-primary)]"
                >
                  ↗
                </span>
              </div>

              <div className="mt-10 space-y-2.5">
                <h3 className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
                  {pillar.title}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pillar.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
});

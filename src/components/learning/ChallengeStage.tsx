"use client";

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { PadhAILogoIcon } from "@/components/brand/PadhAILogo";
import { InteractiveArrayTiles } from "@/components/learning/InteractiveArrayTiles";
import { BINARY_SEARCH_LESSON, MAX_HINTS, MAX_TURNS } from "@/lib/shared/constants";
import type { HintNumber, TutorStatus } from "@/types/api";
import type { ChatTurnMessage } from "@/types/learning";

interface ChallengeStageProps {
  runId: number;
  onSubmitAnswer: (rawAnswer: string) => Promise<boolean>;
  onShowSolution: () => void;
  onNotifyInsert: (snippet: string) => void;
  onOpenExecutionLab: () => void;
  onOpenReflection: () => void;
  messages: ChatTurnMessage[];
  learnerTurns: number;
  hintsUsed: HintNumber;
  clarificationUsed: boolean;
  runCompleted: boolean;
  isLoading: boolean;
  error: string | null;
}

interface ChallengeComposerHandle {
  insertSnippet: (snippet: string) => void;
  focus: () => void;
}

interface ChallengeComposerProps {
  runId: number;
  runCompleted: boolean;
  isLoading: boolean;
  onSubmitAnswer: (rawAnswer: string) => Promise<boolean>;
  onShowSolution: () => void;
}

const ChallengeComposer = memo(
  forwardRef<ChallengeComposerHandle, ChallengeComposerProps>(
    function ChallengeComposer(
      { runId, runCompleted, isLoading, onSubmitAnswer, onShowSolution },
      ref
    ) {
      const [draft, setDraft] = useState("");
      const textareaRef = useRef<HTMLTextAreaElement | null>(null);
      const isMountedRef = useRef(true);
      const textareaId = useId();
      const helperId = useId();

      useEffect(() => {
        isMountedRef.current = true;
        return () => {
          isMountedRef.current = false;
        };
      }, []);

      useEffect(() => {
        if (runId === 0) return;
        const timer = setTimeout(() => {
          textareaRef.current?.focus();
        }, 60);
        return () => clearTimeout(timer);
      }, [runId]);

      useImperativeHandle(
        ref,
        () => ({
          insertSnippet(snippet: string) {
            setDraft((prev) =>
              prev.trim().length === 0 ? snippet : `${prev.trimEnd()} ${snippet}`
            );
            textareaRef.current?.focus();
          },
          focus() {
            textareaRef.current?.focus();
          },
        }),
        []
      );

      async function triggerSubmit() {
        const succeeded = await onSubmitAnswer(draft);
        if (succeeded && isMountedRef.current) {
          setDraft("");
        }
      }

      function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        void triggerSubmit();
      }

      return (
        <form
          onSubmit={handleSubmit}
          className="editorial-card mt-7 rounded-3xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={textareaId}
              className="text-sm font-bold text-[var(--text-primary)]"
            >
              Your Binary Search Reasoning
            </label>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {draft.length}/2000
            </span>
          </div>

          <p id={helperId} className="mt-1 text-xs text-[var(--text-muted)]">
            Show each iteration&apos;s <code>low</code>, <code>high</code>,{" "}
            <code>mid</code>, compared value, and bound update.
          </p>

          <textarea
            ref={textareaRef}
            id={textareaId}
            name="studentAnswer"
            rows={4}
            maxLength={2000}
            value={draft}
            disabled={isLoading || runCompleted}
            aria-describedby={helperId}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                (event.metaKey || event.ctrlKey) &&
                !event.nativeEvent.isComposing &&
                !isLoading &&
                !runCompleted
              ) {
                event.preventDefault();
                void triggerSubmit();
              }
            }}
            placeholder={
              runCompleted
                ? "Run completed. Open the Execution Lab or Reflection to continue."
                : "Example: Start with low=0, high=8, mid=floor((0+8)/2)=4 (value 23 < 31) so low=5..."
            }
            className="mt-3 w-full resize-y rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)] px-4 py-3 text-[max(1rem,1em)] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:cursor-not-allowed disabled:opacity-60"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={isLoading || runCompleted}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--cta-bg)] px-6 py-2.5 text-sm font-semibold text-[var(--cta-text)] transition-all hover:-translate-y-0.5 hover:bg-[var(--cta-hover)] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
              >
                {isLoading ? "Evaluating..." : "Submit Answer"}
              </button>

              <button
                type="button"
                onClick={onShowSolution}
                disabled={isLoading || runCompleted}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lavender)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Show Solution
              </button>
            </div>

            <span className="text-xs text-[var(--text-muted)]">
              {runCompleted ? "Submission locked" : "Ctrl / ⌘ + Enter to submit"}
            </span>
          </div>
        </form>
      );
    }
  )
);

const STATUS_STYLE: Record<
  TutorStatus,
  { label: string; bg: string }
> = {
  correct: { label: "Correct ✓", bg: "var(--accent-mint)" },
  partial: { label: "Partial Reasoning", bg: "var(--accent-lavender-soft)" },
  incorrect: { label: "Needs Adjustment", bg: "var(--accent-pink)" },
  off_topic: { label: "Redirected", bg: "var(--accent-yellow)" },
  needs_clarification: { label: "Clarification", bg: "var(--bg-surface-alt)" },
};

export function ChallengeStage({
  runId,
  onSubmitAnswer,
  onShowSolution,
  onNotifyInsert,
  onOpenExecutionLab,
  onOpenReflection,
  messages,
  learnerTurns,
  hintsUsed,
  clarificationUsed,
  runCompleted,
  isLoading,
  error,
}: ChallengeStageProps) {
  const [showConcept, setShowConcept] = useState(false);
  const conceptId = useId();
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<ChallengeComposerHandle | null>(null);

  const hasGuidanceStarted =
    messages.length > 0 || isLoading || Boolean(error);
  const attemptsLeft = Math.max(0, MAX_TURNS - learnerTurns);

  useEffect(() => {
    if (hasGuidanceStarted) {
      chatEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [messages.length, isLoading, error, hasGuidanceStarted]);

  const handleInsertIndex = useCallback(
    (index: number, value: number) => {
      if (runCompleted || isLoading) return;
      const snippet = `array[${index}] = ${value}`;
      composerRef.current?.insertSnippet(snippet);
      onNotifyInsert(snippet);
    },
    [runCompleted, isLoading, onNotifyInsert]
  );

  return (
    <section className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-12">
      {/* Focused Challenge Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--accent-lavender-strong)]">
            {hasGuidanceStarted ? "Stage 3 · AI Guidance" : "Stage 2 · Challenge"}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl">
            Find 31.{" "}
            <span className="relative inline-block text-[var(--accent-lavender-strong)]">
              Think smarter.
              <svg
                aria-hidden="true"
                viewBox="0 0 220 18"
                fill="none"
                className="pointer-events-none absolute -bottom-1.5 left-0 h-3 w-full"
              >
                <path
                  d="M4 12 C 65 4, 155 4, 216 11"
                  stroke="var(--accent-lavender)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono font-semibold text-[var(--text-primary)]">
            Attempts left: {attemptsLeft}/{MAX_TURNS}
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono font-medium text-[var(--text-secondary)]">
            Hints: {hintsUsed}/{MAX_HINTS}
          </span>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-[var(--text-muted)]">
            Clarification: {clarificationUsed ? "Used" : "1 left"}
          </span>
        </div>
      </div>

      {/* Challenge Prompt + Optional Concept Refresher */}
      <div className="mt-6 space-y-3">
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
          {BINARY_SEARCH_LESSON.practiceQuestion}
        </p>

        <div>
          <button
            type="button"
            aria-expanded={showConcept}
            aria-controls={conceptId}
            onClick={() => setShowConcept((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lavender)]"
          >
            <span>
              {showConcept ? "Hide concept refresher" : "Optional concept refresher"}
            </span>
            <span aria-hidden="true">{showConcept ? "−" : "+"}</span>
          </button>

          {showConcept ? (
            <ul
              id={conceptId}
              className="animate-fade-up mt-3 space-y-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]"
            >
              {BINARY_SEARCH_LESSON.conceptRules.map((rule) => (
                <li key={rule}>• {rule}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      {/* Exploratory Array Tiles (zero spoilers) */}
      <div className="mt-7">
        <InteractiveArrayTiles
          mode="explore"
          onInsertIndex={handleInsertIndex}
          disabled={isLoading || runCompleted}
        />
      </div>

      {/* Screen 3: AI Guidance (Hidden until the student submits an answer!) */}
      {hasGuidanceStarted ? (
        <section
          aria-labelledby="ai-guidance-heading"
          className="animate-fade-up editorial-card mt-7 rounded-3xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
            <div className="flex items-center gap-2.5">
              <PadhAILogoIcon className="h-8 w-8" />
              <div>
                <h2
                  id="ai-guidance-heading"
                  className="text-sm font-bold text-[var(--text-primary)]"
                >
                  PadhAI Tutor
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Adaptive reasoning feedback
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Turn {learnerTurns}/{MAX_TURNS}
            </span>
          </div>

          <div className="max-h-[380px] space-y-4 overflow-y-auto pr-1">
            {messages.map((item) => {
              if (item.role === "student") {
                return (
                  <div key={item.id} className="animate-fade-up flex justify-end">
                    <div className="max-w-xl rounded-3xl rounded-tr-sm border border-[var(--border-hairline)] bg-[var(--accent-lavender-soft)] px-4 py-3 text-sm text-[var(--text-primary)]">
                      <div className="mb-1 flex items-center justify-between gap-4 text-[11px] font-semibold text-[var(--text-secondary)]">
                        <span>You</span>
                        <span className="font-mono">Turn {item.turnNumber}</span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {item.content}
                      </p>
                    </div>
                  </div>
                );
              }

              const evalData = item.evaluation;
              const badgeMeta = evalData
                ? STATUS_STYLE[evalData.status]
                : STATUS_STYLE.needs_clarification;

              return (
                <article
                  key={item.id}
                  className="animate-fade-up max-w-2xl space-y-3 rounded-3xl rounded-tl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      PadhAI Tutor
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.isFallback ? (
                        <span className="rounded-full bg-[var(--accent-yellow)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                          Provider Fallback
                        </span>
                      ) : null}
                      <span
                        className="rounded-full border border-[var(--border-hairline)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]"
                        style={{ backgroundColor: badgeMeta.bg }}
                      >
                        {badgeMeta.label}
                      </span>
                    </div>
                  </div>

                  <p className="leading-relaxed text-[var(--text-primary)]">
                    {evalData?.feedback ?? item.content}
                  </p>

                  {evalData?.misconception ? (
                    <div
                      className="rounded-2xl border border-[var(--border-hairline)] p-3 text-xs"
                      style={{ backgroundColor: "var(--accent-pink)" }}
                    >
                      <p className="font-bold text-[var(--text-primary)]">
                        Misconception noticed
                      </p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        {evalData.misconception}
                      </p>
                    </div>
                  ) : null}

                  {evalData?.hint && !evalData.should_reveal_solution ? (
                    <div
                      className="rounded-2xl border border-[var(--border-hairline)] p-3.5 text-xs"
                      style={{ backgroundColor: "var(--accent-yellow)" }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--text-primary)]">
                          Hint {evalData.hint_number} of {MAX_HINTS}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed text-[var(--text-primary)]">
                        {evalData.hint}
                      </p>
                    </div>
                  ) : null}
                </article>
              );
            })}

            {isLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-lavender-strong)] animate-typing-dot" />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[var(--accent-lavender-strong)] animate-typing-dot"
                    style={{ animationDelay: "0.18s" }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[var(--accent-lavender-strong)] animate-typing-dot"
                    style={{ animationDelay: "0.36s" }}
                  />
                </span>
                <span>Evaluating your reasoning...</span>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-2xl border border-[var(--border-strong)] p-4 text-xs"
                style={{ backgroundColor: "var(--accent-pink)" }}
              >
                <p className="font-bold text-[var(--text-primary)]">
                  AI Provider Fallback Notice
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">{error}</p>
              </div>
            ) : null}

            <div ref={chatEndRef} />
          </div>

          {runCompleted ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Run complete! Ready to explore the scripted Binary Search walkthrough.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenExecutionLab}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--cta-bg)] px-5 py-2 text-xs font-semibold text-[var(--cta-text)] transition-transform hover:-translate-y-0.5"
                >
                  Open Binary Search Lab →
                </button>
                <button
                  type="button"
                  onClick={onOpenReflection}
                  className="inline-flex min-h-10 cursor-pointer items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-lavender)]"
                >
                  View Reflection
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <ChallengeComposer
        ref={composerRef}
        runId={runId}
        runCompleted={runCompleted}
        isLoading={isLoading}
        onSubmitAnswer={onSubmitAnswer}
        onShowSolution={onShowSolution}
      />
    </section>
  );
}

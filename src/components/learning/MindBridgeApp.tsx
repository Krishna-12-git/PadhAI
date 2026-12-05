"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LandingStage } from "@/components/landing/LandingStage";
import { AppFooter } from "@/components/layout/AppFooter";
import { AppHeader, type LearningStage } from "@/components/layout/AppHeader";
import { ChallengeStage } from "@/components/learning/ChallengeStage";
import { ExecutionLabStage } from "@/components/learning/ExecutionLabStage";
import { ReflectionStage } from "@/components/learning/ReflectionStage";
import {
  resetTutorSession,
  submitTutorAttempt,
} from "@/lib/frontend/api-client";
import { buildRunSummary } from "@/lib/frontend/run-summary";
import { MAX_TURNS } from "@/lib/shared/constants";
import type { HintNumber, TutorHistoryTurn } from "@/types/api";
import type { ChatTurnMessage } from "@/types/learning";

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `run-${Date.now()}`;
}

export function MindBridgeApp() {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);

  const [stage, setStage] = useState<LearningStage>("landing");
  const [answer, setAnswer] = useState("");
  const [messages, setMessages] = useState<ChatTurnMessage[]>([]);
  const [learnerTurns, setLearnerTurns] = useState(0);
  const [hintsUsed, setHintsUsed] = useState<HintNumber>(0);
  const [clarificationUsed, setClarificationUsed] = useState(false);
  const [runCompleted, setRunCompleted] = useState(false);
  const [solutionRevealed, setSolutionRevealed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  function getSessionId(): string {
    if (!sessionIdRef.current) {
      sessionIdRef.current = createSessionId();
    }
    return sessionIdRef.current;
  }

  const lastTutorEval = useMemo(() => {
    const tutorMsgs = messages.filter((m) => m.role === "tutor");
    return tutorMsgs.at(-1)?.evaluation;
  }, [messages]);

  const solvedCorrect = lastTutorEval?.status === "correct";
  const executionUnlocked =
    runCompleted && (solvedCorrect || solutionRevealed);

  const summary = useMemo(() => {
    if (!runCompleted) {
      return null;
    }
    return buildRunSummary({
      messages,
      turnCount: learnerTurns,
      hintsUsed,
      solutionRevealed,
    });
  }, [runCompleted, messages, learnerTurns, hintsUsed, solutionRevealed]);

  function navigateToLanding(scrollToHowItWorks = false) {
    setStage("landing");
    if (scrollToHowItWorks) {
      setTimeout(() => {
        document
          .getElementById("how-it-works")
          ?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function navigateToLab() {
    if (executionUnlocked && stage === "execution") {
      return;
    }
    if (runCompleted && summary && stage === "reflection") {
      return;
    }
    setStage(messages.length > 0 ? "guidance" : "challenge");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleInsertIndex(index: number, value: number) {
    if (runCompleted || isLoading) return;
    const snippet = `array[${index}] = ${value}`;
    setAnswer((prev) =>
      prev.trim().length === 0 ? snippet : `${prev.trimEnd()} ${snippet}`
    );
    setToast(`Inserted "${snippet}" into your reasoning.`);
    textareaRef.current?.focus();
  }

  async function handleSubmitAnswer() {
    if (
      isSubmittingRef.current ||
      isLoading ||
      runCompleted ||
      learnerTurns >= MAX_TURNS
    ) {
      return;
    }

    isSubmittingRef.current = true;
    const trimmed = answer.trim();
    const displayStudentMessage =
      trimmed.length > 0 ? trimmed : "(Empty submission)";

    setError(null);
    setIsLoading(true);
    setStage("guidance");

    const history: TutorHistoryTurn[] = messages.slice(-6).map((item) => ({
      role: item.role,
      content: item.content,
    }));

    try {
      const {
        evaluation,
        serverTurnsUsed,
        serverHintsUsed,
        serverClarificationUsed,
        serverCompleted,
        isFallback,
      } = await submitTutorAttempt({
        action: "submit",
        message: trimmed,
        session_id: getSessionId(),
        history,
      });

      const resolvedTurn =
        serverTurnsUsed ?? Math.min(MAX_TURNS, learnerTurns + 1);
      const resolvedHints = (
        serverHintsUsed ??
        (!evaluation.should_reveal_solution &&
        evaluation.hint_number > hintsUsed
          ? evaluation.hint_number
          : hintsUsed)
      ) as HintNumber;
      const resolvedClarification =
        serverClarificationUsed ??
        (clarificationUsed || evaluation.status === "needs_clarification");

      const studentMsg: ChatTurnMessage = {
        id: `student-${resolvedTurn}-${Date.now()}`,
        role: "student",
        content: displayStudentMessage,
        turnNumber: resolvedTurn,
      };

      const tutorMsg: ChatTurnMessage = {
        id: `tutor-${resolvedTurn}-${Date.now()}`,
        role: "tutor",
        content: evaluation.feedback,
        turnNumber: resolvedTurn,
        evaluation,
        isFallback,
      };

      const shouldReveal = evaluation.should_reveal_solution;
      const shouldEnd =
        serverCompleted ??
        (evaluation.status === "correct" ||
          shouldReveal ||
          resolvedTurn >= MAX_TURNS);

      setMessages((prev) => [...prev, studentMsg, tutorMsg]);
      setAnswer("");
      setLearnerTurns(resolvedTurn);
      setHintsUsed(resolvedHints);
      setClarificationUsed(resolvedClarification);
      if (shouldReveal) {
        setSolutionRevealed(true);
      }
      if (shouldEnd) {
        setRunCompleted(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to evaluate your answer right now."
      );
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
    }
  }

  async function handleShowSolution() {
    if (
      isSubmittingRef.current ||
      isLoading ||
      runCompleted ||
      learnerTurns >= MAX_TURNS
    ) {
      return;
    }

    isSubmittingRef.current = true;
    setError(null);
    setIsLoading(true);

    try {
      const { serverTurnsUsed, serverHintsUsed } = await submitTutorAttempt({
        action: "reveal_solution",
        session_id: getSessionId(),
      });

      setLearnerTurns(
        serverTurnsUsed ?? Math.min(MAX_TURNS, learnerTurns + 1)
      );
      if (typeof serverHintsUsed === "number") {
        setHintsUsed(serverHintsUsed);
      }
      setSolutionRevealed(true);
      setRunCompleted(true);
      setStage("execution");
      setToast("Solution unlocked — stepping into the Execution Lab.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reveal solution on the server right now."
      );
      setStage("guidance");
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
    }
  }

  function handleStartNewRun() {
    const previousSessionId = sessionIdRef.current;
    if (previousSessionId) {
      void resetTutorSession(previousSessionId);
    }
    sessionIdRef.current = createSessionId();

    setAnswer("");
    setMessages([]);
    setLearnerTurns(0);
    setHintsUsed(0);
    setClarificationUsed(false);
    setRunCompleted(false);
    setSolutionRevealed(false);
    setError(null);
    setStage("challenge");
    setToast("New run started — counters and context reset.");
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
  }

  const stageItems: Array<{
    id: LearningStage;
    label: string;
    unlocked: boolean;
  }> = [
    { id: "challenge", label: "Challenge", unlocked: true },
    {
      id: "guidance",
      label: "AI Guidance",
      unlocked: messages.length > 0 || isLoading || Boolean(error),
    },
    { id: "execution", label: "Execution Lab", unlocked: executionUnlocked },
    { id: "reflection", label: "Reflection", unlocked: runCompleted && Boolean(summary) },
  ];

  return (
    <>
      <AppHeader
        activeStage={stage}
        onNavigateLanding={navigateToLanding}
        onNavigateLab={navigateToLab}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Stage Progress Pill Bar inside Learning Lab */}
        {stage !== "landing" ? (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/70">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-2.5 sm:px-8">
              <div
                role="navigation"
                aria-label="Learning stages"
                className="flex flex-wrap items-center gap-1.5 text-xs"
              >
                {stageItems.map((item, idx) => {
                  const isActive = stage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!item.unlocked}
                      onClick={() => {
                        if (item.unlocked) {
                          setStage(item.id);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
                        isActive
                          ? "bg-[var(--cta-bg)] font-semibold text-[var(--cta-text)]"
                          : item.unlocked
                            ? "cursor-pointer text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]"
                            : "cursor-not-allowed text-[var(--text-muted)] opacity-45"
                      }`}
                    >
                      <span className="font-mono text-[11px]">
                        {idx + 2}.
                      </span>
                      <span>{item.label}</span>
                      {!item.unlocked && (item.id === "execution" || item.id === "reflection") ? (
                        <span aria-hidden="true" className="text-[10px]">
                          🔒
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleStartNewRun}
                disabled={isLoading}
                className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lavender)] disabled:opacity-45"
              >
                Start New Run
              </button>
            </div>
          </div>
        ) : null}

        {/* Toast banner */}
        {toast ? (
          <div className="mx-auto max-w-4xl px-5 pt-4 sm:px-8">
            <div
              role="status"
              aria-live="polite"
              className="animate-fade-up flex items-center justify-between gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-lavender-soft)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="rounded-full px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-black/10"
              >
                ✕
              </button>
            </div>
          </div>
        ) : null}

        {stage === "landing" ? (
          <LandingStage
            hasStartedRun={learnerTurns > 0 || runCompleted}
            onStartLearning={() => {
              setStage(messages.length > 0 ? "guidance" : "challenge");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : null}

        {stage === "challenge" || stage === "guidance" ? (
          <ChallengeStage
            answer={answer}
            onAnswerChange={setAnswer}
            onSubmitAnswer={() => void handleSubmitAnswer()}
            onShowSolution={() => void handleShowSolution()}
            onInsertIndex={handleInsertIndex}
            onOpenExecutionLab={() => {
              if (executionUnlocked) {
                setStage("execution");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            onOpenReflection={() => {
              if (runCompleted && summary) {
                setStage("reflection");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            messages={messages}
            learnerTurns={learnerTurns}
            hintsUsed={hintsUsed}
            clarificationUsed={clarificationUsed}
            runCompleted={runCompleted}
            isLoading={isLoading}
            error={error}
            textareaRef={textareaRef}
          />
        ) : null}

        {stage === "execution" && executionUnlocked ? (
          <ExecutionLabStage
            onContinueToReflection={() => {
              setStage("reflection");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onBackToGuidance={() => {
              setStage(messages.length > 0 ? "guidance" : "challenge");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : null}

        {stage === "reflection" && runCompleted && summary ? (
          <ReflectionStage
            summary={summary}
            learnerTurns={learnerTurns}
            hintsUsed={hintsUsed}
            onReplayExecution={() => {
              if (executionUnlocked) {
                setStage("execution");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            onStartNewRun={handleStartNewRun}
          />
        ) : null}
      </main>
      <AppFooter />
    </>
  );
}

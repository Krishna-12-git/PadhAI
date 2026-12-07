"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { LandingStage } from "@/components/landing/LandingStage";
import { AppFooter } from "@/components/layout/AppFooter";
import { AppHeader, type LearningStage } from "@/components/layout/AppHeader";
import { ChallengeStage } from "@/components/learning/ChallengeStage";
import {
  resetTutorSession,
  submitTutorAttempt,
} from "@/lib/frontend/api-client";
import { buildRunSummary } from "@/lib/frontend/run-summary";
import { MAX_TURNS } from "@/lib/shared/constants";
import type { HintNumber, TutorHistoryTurn, TutorResponse } from "@/types/api";
import type { ChatTurnMessage } from "@/types/learning";

const ExecutionLabStage = dynamic(
  () =>
    import("@/components/learning/ExecutionLabStage").then(
      (mod) => mod.ExecutionLabStage
    ),
  {
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto max-w-6xl px-5 py-16 text-center text-sm font-medium text-[var(--text-secondary)] sm:px-8"
      >
        Loading the scripted Binary Search Lab...
      </div>
    ),
  }
);

const ReflectionStage = dynamic(
  () =>
    import("@/components/learning/ReflectionStage").then(
      (mod) => mod.ReflectionStage
    ),
  {
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto max-w-3xl px-5 py-16 text-center text-sm font-medium text-[var(--text-secondary)] sm:px-8"
      >
        Loading learning reflection...
      </div>
    ),
  }
);

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `run-${Date.now()}`;
}

function resolveHintNumber(
  serverHintsUsed: HintNumber | undefined,
  evaluation: TutorResponse,
  currentHintsUsed: HintNumber
): HintNumber {
  if (serverHintsUsed !== undefined) {
    return serverHintsUsed;
  }
  if (!evaluation.should_reveal_solution && evaluation.hint_number > currentHintsUsed) {
    return evaluation.hint_number;
  }
  return currentHintsUsed;
}

interface TutorRunState {
  runId: number;
  messages: ChatTurnMessage[];
  learnerTurns: number;
  hintsUsed: HintNumber;
  clarificationUsed: boolean;
  runCompleted: boolean;
  solutionRevealed: boolean;
  isLoading: boolean;
  error: string | null;
}

type TutorRunAction =
  | { type: "START_LOADING" }
  | {
      type: "SUBMIT_SUCCESS";
      studentMsg: ChatTurnMessage;
      tutorMsg: ChatTurnMessage;
      resolvedTurn: number;
      resolvedHints: HintNumber;
      resolvedClarification: boolean;
      shouldReveal: boolean;
      shouldEnd: boolean;
    }
  | {
      type: "SOLUTION_REVEALED";
      resolvedTurn: number;
      resolvedHints: HintNumber;
    }
  | { type: "REQUEST_ERROR"; error: string }
  | { type: "RESET_RUN" };

const INITIAL_RUN_STATE: TutorRunState = {
  runId: 0,
  messages: [],
  learnerTurns: 0,
  hintsUsed: 0,
  clarificationUsed: false,
  runCompleted: false,
  solutionRevealed: false,
  isLoading: false,
  error: null,
};

function tutorRunReducer(
  state: TutorRunState,
  action: TutorRunAction
): TutorRunState {
  switch (action.type) {
    case "START_LOADING":
      return { ...state, error: null, isLoading: true };
    case "SUBMIT_SUCCESS":
      return {
        ...state,
        messages: [...state.messages, action.studentMsg, action.tutorMsg],
        learnerTurns: action.resolvedTurn,
        hintsUsed: action.resolvedHints,
        clarificationUsed: action.resolvedClarification,
        solutionRevealed: state.solutionRevealed || action.shouldReveal,
        runCompleted: state.runCompleted || action.shouldEnd,
        isLoading: false,
        error: null,
      };
    case "SOLUTION_REVEALED":
      return {
        ...state,
        learnerTurns: action.resolvedTurn,
        hintsUsed: action.resolvedHints,
        solutionRevealed: true,
        runCompleted: true,
        isLoading: false,
        error: null,
      };
    case "REQUEST_ERROR":
      return { ...state, isLoading: false, error: action.error };
    case "RESET_RUN":
      return { ...INITIAL_RUN_STATE, runId: state.runId + 1 };
  }
}

export function MindBridgeApp() {
  const sessionIdRef = useRef<string | null>(null);
  const isSubmittingRef = useRef(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [stage, setStage] = useState<LearningStage>("landing");
  const [runState, dispatch] = useReducer(tutorRunReducer, INITIAL_RUN_STATE);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  function getSessionId(): string {
    if (!sessionIdRef.current) {
      sessionIdRef.current = createSessionId();
    }
    return sessionIdRef.current;
  }

  const lastTutorEval = useMemo(() => {
    const tutorMsgs = runState.messages.filter((m) => m.role === "tutor");
    return tutorMsgs.at(-1)?.evaluation;
  }, [runState.messages]);

  const solvedCorrect = lastTutorEval?.status === "correct";
  const executionUnlocked =
    runState.runCompleted && (solvedCorrect || runState.solutionRevealed);

  const summary = useMemo(() => {
    if (!runState.runCompleted) {
      return null;
    }
    return buildRunSummary({
      messages: runState.messages,
      turnCount: runState.learnerTurns,
      hintsUsed: runState.hintsUsed,
      solutionRevealed: runState.solutionRevealed,
    });
  }, [
    runState.runCompleted,
    runState.messages,
    runState.learnerTurns,
    runState.hintsUsed,
    runState.solutionRevealed,
  ]);

  const navigateToLanding = useCallback((scrollToHowItWorks = false) => {
    setStage("landing");
    if (scrollToHowItWorks) {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        document
          .getElementById("how-it-works")
          ?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const navigateToLab = useCallback(() => {
    if (executionUnlocked && stage === "execution") {
      return;
    }
    if (runState.runCompleted && summary && stage === "reflection") {
      return;
    }
    setStage(runState.messages.length > 0 ? "guidance" : "challenge");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [executionUnlocked, stage, runState.runCompleted, summary, runState.messages.length]);

  const handleStartLearning = useCallback(() => {
    setStage(runState.messages.length > 0 ? "guidance" : "challenge");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [runState.messages.length]);

  const handleNotifyInsert = useCallback((snippet: string) => {
    setToast(`Inserted "${snippet}" into your reasoning.`);
  }, []);

  const handleSubmitAnswer = useCallback(
    async (rawAnswer: string): Promise<boolean> => {
      if (
        isSubmittingRef.current ||
        runState.isLoading ||
        runState.runCompleted ||
        runState.learnerTurns >= MAX_TURNS
      ) {
        return false;
      }

      isSubmittingRef.current = true;
      const trimmed = rawAnswer.trim();
      const displayStudentMessage =
        trimmed.length > 0 ? trimmed : "(Empty submission)";

      dispatch({ type: "START_LOADING" });
      setStage("guidance");

      const history: TutorHistoryTurn[] = runState.messages
        .slice(-6)
        .map((item) => ({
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
          serverTurnsUsed ?? Math.min(MAX_TURNS, runState.learnerTurns + 1);
        const resolvedHints = resolveHintNumber(
          serverHintsUsed,
          evaluation,
          runState.hintsUsed
        );
        const resolvedClarification =
          serverClarificationUsed ??
          (runState.clarificationUsed ||
            evaluation.status === "needs_clarification");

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

        dispatch({
          type: "SUBMIT_SUCCESS",
          studentMsg,
          tutorMsg,
          resolvedTurn,
          resolvedHints,
          resolvedClarification,
          shouldReveal,
          shouldEnd,
        });
        return true;
      } catch (err) {
        dispatch({
          type: "REQUEST_ERROR",
          error:
            err instanceof Error
              ? err.message
              : "Unable to evaluate your answer right now.",
        });
        return false;
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [
      runState.isLoading,
      runState.runCompleted,
      runState.learnerTurns,
      runState.messages,
      runState.hintsUsed,
      runState.clarificationUsed,
    ]
  );

  const handleShowSolution = useCallback(async () => {
    if (
      isSubmittingRef.current ||
      runState.isLoading ||
      runState.runCompleted ||
      runState.learnerTurns >= MAX_TURNS
    ) {
      return;
    }

    isSubmittingRef.current = true;
    dispatch({ type: "START_LOADING" });

    try {
      const { serverTurnsUsed, serverHintsUsed } = await submitTutorAttempt({
        action: "reveal_solution",
        session_id: getSessionId(),
      });

      dispatch({
        type: "SOLUTION_REVEALED",
        resolvedTurn:
          serverTurnsUsed ?? Math.min(MAX_TURNS, runState.learnerTurns + 1),
        resolvedHints: serverHintsUsed ?? runState.hintsUsed,
      });
      setStage("execution");
      setToast("Solution unlocked — stepping into the Execution Lab.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      dispatch({
        type: "REQUEST_ERROR",
        error:
          err instanceof Error
            ? err.message
            : "Unable to reveal solution on the server right now.",
      });
      setStage("guidance");
    } finally {
      isSubmittingRef.current = false;
    }
  }, [
    runState.isLoading,
    runState.runCompleted,
    runState.learnerTurns,
    runState.hintsUsed,
  ]);

  const handleStartNewRun = useCallback(() => {
    const previousSessionId = sessionIdRef.current;
    if (previousSessionId) {
      void resetTutorSession(previousSessionId);
    }
    sessionIdRef.current = createSessionId();

    dispatch({ type: "RESET_RUN" });
    setStage("challenge");
    setToast("New run started — counters and context reset.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const stageItems: Array<{
    id: LearningStage;
    label: string;
    unlocked: boolean;
  }> = [
    { id: "challenge", label: "Challenge", unlocked: true },
    {
      id: "guidance",
      label: "AI Guidance",
      unlocked:
        runState.messages.length > 0 ||
        runState.isLoading ||
        Boolean(runState.error),
    },
    { id: "execution", label: "Execution Lab", unlocked: executionUnlocked },
    {
      id: "reflection",
      label: "Reflection",
      unlocked: runState.runCompleted && Boolean(summary),
    },
  ];

  return (
    <>
      <AppHeader
        activeStage={stage}
        onNavigateLanding={navigateToLanding}
        onNavigateLab={navigateToLab}
      />

      <main id="main-content" tabIndex={-1} className="flex-1">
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
                      {!item.unlocked &&
                      (item.id === "execution" || item.id === "reflection") ? (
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
                disabled={runState.isLoading}
                className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lavender)] disabled:opacity-45"
              >
                Start New Run
              </button>
            </div>
          </div>
        ) : null}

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
            hasStartedRun={runState.learnerTurns > 0 || runState.runCompleted}
            onStartLearning={handleStartLearning}
          />
        ) : null}

        {stage === "challenge" || stage === "guidance" ? (
          <ChallengeStage
            key={runState.runId}
            runId={runState.runId}
            onSubmitAnswer={handleSubmitAnswer}
            onShowSolution={() => void handleShowSolution()}
            onNotifyInsert={handleNotifyInsert}
            onOpenExecutionLab={() => {
              if (executionUnlocked) {
                setStage("execution");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            onOpenReflection={() => {
              if (runState.runCompleted && summary) {
                setStage("reflection");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            }}
            messages={runState.messages}
            learnerTurns={runState.learnerTurns}
            hintsUsed={runState.hintsUsed}
            clarificationUsed={runState.clarificationUsed}
            runCompleted={runState.runCompleted}
            isLoading={runState.isLoading}
            error={runState.error}
          />
        ) : null}

        {stage === "execution" && executionUnlocked ? (
          <ExecutionLabStage
            onContinueToReflection={() => {
              setStage("reflection");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onBackToGuidance={() => {
              setStage(runState.messages.length > 0 ? "guidance" : "challenge");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : null}

        {stage === "reflection" && runState.runCompleted && summary ? (
          <ReflectionStage
            summary={summary}
            learnerTurns={runState.learnerTurns}
            hintsUsed={runState.hintsUsed}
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

"use client";

import { memo, useEffect, useState } from "react";
import { PadhAILogo } from "@/components/brand/PadhAILogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { fetchHealthStatus } from "@/lib/frontend/api-client";
import { APP_NAME } from "@/lib/shared/constants";

export type LearningStage =
  | "landing"
  | "challenge"
  | "guidance"
  | "execution"
  | "reflection";

type TutorConnectionState = "checking" | "online" | "offline";

interface AppHeaderProps {
  publicMode?: boolean;
  activeStage: LearningStage;
  onNavigateLanding: (scrollToHowItWorks?: boolean) => void;
  onNavigateLab: () => void;
}

export const AppHeader = memo(function AppHeader({
  activeStage,
  publicMode = false,
  onNavigateLanding,
  onNavigateLab,
}: AppHeaderProps) {
  const [connection, setConnection] =
    useState<TutorConnectionState>("checking");

  useEffect(() => {
    if (publicMode) return;
    const controller = new AbortController();

    fetchHealthStatus(controller.signal)
      .then((health) => {
        setConnection(
          health.ok && health.gemini.configured ? "online" : "offline"
        );
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setConnection("offline");
      });

    return () => controller.abort();
  }, [publicMode]);

  const isLabActive = activeStage !== "landing";

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => onNavigateLanding(false)}
          className="group inline-flex min-h-10 cursor-pointer items-center rounded-lg text-left"
        >
          <PadhAILogo iconClassName="h-9 w-9" textClassName="text-lg" />
          <span className="sr-only">{APP_NAME} Home</span>
        </button>

        {/* Center Minimal Editorial Nav */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 text-sm font-medium md:flex"
        >
          <button
            type="button"
            onClick={() => onNavigateLanding(true)}
            className="relative py-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <span>How it works</span>
            {!isLabActive ? (
              <svg
                aria-hidden="true"
                viewBox="0 0 120 38"
                fill="none"
                className="pointer-events-none absolute -inset-x-3 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+24px)]"
              >
                <ellipse
                  cx="60"
                  cy="19"
                  rx="55"
                  ry="14"
                  transform="rotate(-4 60 19)"
                  stroke="var(--accent-lavender)"
                  strokeWidth="1.6"
                />
              </svg>
            ) : null}
          </button>

          <button
            type="button"
            onClick={onNavigateLab}
            className="relative py-1 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <span
              className={
                isLabActive ? "font-semibold text-[var(--text-primary)]" : ""
              }
            >
              Learning Lab
            </span>
            {isLabActive ? (
              <svg
                aria-hidden="true"
                viewBox="0 0 120 38"
                fill="none"
                className="pointer-events-none absolute -inset-x-3 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+24px)]"
              >
                <ellipse
                  cx="60"
                  cy="19"
                  rx="55"
                  ry="14"
                  transform="rotate(-4 60 19)"
                  stroke="var(--accent-lavender)"
                  strokeWidth="1.6"
                />
              </svg>
            ) : null}
          </button>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <div
            role="status"
            aria-live="polite"
            className="hidden items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] sm:inline-flex"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                connection === "online"
                  ? "bg-emerald-500"
                  : connection === "offline"
                    ? "bg-amber-500"
                    : "bg-slate-400"
              }`}
            />
            <span>
              {publicMode ? "Public learning lab" : connection === "online"
                ? "AI Tutor Online"
                : connection === "offline"
                  ? "AI Tutor Offline"
                  : "Connecting..."}
            </span>
          </div>

          <ThemeToggle />
        </div>
      </div>

      {/* Mobile compact navigation */}
      <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-5 py-2 text-xs md:hidden">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => onNavigateLanding(true)}
            className={`font-medium ${
              !isLabActive
                ? "text-[var(--accent-lavender-strong)] underline decoration-[var(--accent-lavender)] underline-offset-4"
                : "text-[var(--text-secondary)]"
            }`}
          >
            How it works
          </button>
          <button
            type="button"
            onClick={onNavigateLab}
            className={`font-medium ${
              isLabActive
                ? "text-[var(--accent-lavender-strong)] underline decoration-[var(--accent-lavender)] underline-offset-4"
                : "text-[var(--text-secondary)]"
            }`}
          >
            Learning Lab
          </button>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              connection === "online" ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {publicMode ? "Public learning lab" : connection === "online" ? "Tutor Online" : "Tutor Offline"}
        </span>
      </div>
    </header>
  );
});

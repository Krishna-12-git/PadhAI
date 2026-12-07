import { memo } from "react";
import { PadhAILogo } from "@/components/brand/PadhAILogo";
import { APP_TAGLINE } from "@/lib/shared/constants";

export const AppFooter = memo(function AppFooter({ publicMode = false }: { publicMode?: boolean }) {
  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-page)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <PadhAILogo iconClassName="h-6 w-6" textClassName="text-sm" />
          <span aria-hidden="true">·</span>
          <span>{APP_TAGLINE}</span>
        </div>
        <p>{publicMode ? "Coding lessons and interactive practice" : "Adaptive AI Tutor · Guided Reasoning & Visual Execution"}</p>
      </div>
    </footer>
  );
});

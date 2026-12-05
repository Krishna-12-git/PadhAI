import { PadhAILogo } from "@/components/brand/PadhAILogo";
import { APP_SUBTITLE } from "@/lib/shared/constants";

export function AppFooter() {
  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-page)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <PadhAILogo iconClassName="h-6 w-6" textClassName="text-sm" />
          <span aria-hidden="true">·</span>
          <span>{APP_SUBTITLE}</span>
        </div>
        <p>Adaptive AI Tutor · Guided Reasoning &amp; Visual Execution</p>
      </div>
    </footer>
  );
}

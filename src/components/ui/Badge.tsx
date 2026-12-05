import type { ReactNode } from "react";

type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
}

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: "border-slate-700/90 bg-slate-800/75 text-slate-200",
  accent: "border-violet-400/40 bg-violet-500/15 text-violet-200",
  success: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  warning: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  danger: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  info: "border-sky-400/40 bg-sky-500/15 text-sky-200",
};

export function Badge({ children, tone = "neutral" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${TONE_STYLES[tone]}`}
    >
      {children}
    </span>
  );
}

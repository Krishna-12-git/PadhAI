import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";

interface BaseProps {
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
}

type ButtonProps = BaseProps & ButtonHTMLAttributes<HTMLButtonElement>;

interface LinkButtonProps extends BaseProps {
  href: string;
}

const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500 active:from-violet-700 active:to-indigo-700",
  secondary:
    "border border-slate-700/90 bg-slate-900/80 text-slate-100 hover:border-violet-400/50 hover:bg-slate-800/90 active:bg-slate-900",
  ghost:
    "text-slate-300 hover:bg-slate-800/70 hover:text-slate-50 active:bg-slate-800",
};

const BASE_CLASSES =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-45";

export function Button({
  children,
  variant = "primary",
  type = "button",
  className = "",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${BASE_CLASSES} ${VARIANT_STYLES[variant]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

export function LinkButton({
  children,
  href,
  variant = "primary",
  className = "",
}: LinkButtonProps) {
  return (
    <Link
      href={href}
      className={`${BASE_CLASSES} ${VARIANT_STYLES[variant]} ${className}`.trim()}
    >
      {children}
    </Link>
  );
}

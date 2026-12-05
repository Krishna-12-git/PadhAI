"use client";

import { memo, useMemo } from "react";
import {
  EXECUTION_LANGUAGE_ORDER,
  EXECUTION_LANGUAGES,
  type ExecutionLanguageId,
  type ExecutionLanguageSpec,
} from "@/lib/shared/execution-frames";
import {
  tokenizeCodeLine,
  type SyntaxTokenKind,
} from "@/lib/shared/syntax-highlight";

const TOKEN_CLASSES: Record<SyntaxTokenKind, string> = {
  keyword: "text-[#C4B5FD] font-semibold",
  type: "text-[#93C5FD]",
  builtin: "text-[#FDE7B0]",
  number: "text-[#F3D5E8]",
  operator: "text-[#A7F3D0]",
  plain: "text-[#F8F7F2]/90",
};

function LanguageIcon({ id }: { id: ExecutionLanguageId }) {
  switch (id) {
    case "c":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/20 font-mono text-[10px] font-extrabold text-sky-400"
        >
          C
        </span>
      );
    case "cpp":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-indigo-500/20 font-mono text-[9px] font-extrabold text-indigo-300"
        >
          C++
        </span>
      );
    case "java":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className="h-4 w-4 text-amber-400"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4 9h9v3.5a3.5 3.5 0 0 1-3.5 3.5h-2A3.5 3.5 0 0 1 4 12.5V9Zm9 0h1.5a2 2 0 0 1 0 4H13M7 4.5c0 1.2 1.5 1.5 1.5 2.7M10 4c0 1.2 1.5 1.5 1.5 2.7"
          />
        </svg>
      );
    case "python":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          className="h-4 w-4"
        >
          <path
            d="M9.8 2.5c-2.8 0-2.6 1.2-2.6 1.2v1.3h2.7v.4H6.1S3.5 5.1 3.5 8c0 2.9 2.2 2.8 2.2 2.8h1.3V9.5s-.1-1.8 1.8-1.8h2.9s1.6 0 1.6-1.6V3.9s.2-1.4-3.5-1.4Zm-1.4.8a.6.6 0 1 1 0 1.2.6.6 0 0 1 0-1.2Z"
            fill="#60A5FA"
          />
          <path
            d="M10.2 17.5c2.8 0 2.6-1.2 2.6-1.2V15h-2.7v-.4h3.8s2.6.3 2.6-2.6c0-2.9-2.2-2.8-2.2-2.8H13v1.3s.1 1.8-1.8 1.8H8.3s-1.6 0-1.6 1.6v2.2s-.2 1.4 3.5 1.4Zm1.4-.8a.6.6 0 1 1 0-1.2.6.6 0 0 1 0 1.2Z"
            fill="#FDE7B0"
          />
        </svg>
      );
    case "javascript":
      return (
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#FDE7B0] font-mono text-[10px] font-extrabold text-[#111111]"
        >
          JS
        </span>
      );
  }
}

interface ExecutionLanguageSelectorProps {
  selectedLanguage: ExecutionLanguageId;
  stepNumber: number;
  onSelectLanguage: (langId: ExecutionLanguageId) => void;
}

export const ExecutionLanguageSelector = memo(function ExecutionLanguageSelector({
  selectedLanguage,
  stepNumber,
  onSelectLanguage,
}: ExecutionLanguageSelectorProps) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <div
        role="group"
        aria-label="Select programming language"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-sm"
      >
        {EXECUTION_LANGUAGE_ORDER.map((langId) => {
          const spec = EXECUTION_LANGUAGES[langId];
          const isSelected = selectedLanguage === langId;
          return (
            <button
              key={langId}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectLanguage(langId)}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                isSelected
                  ? "bg-[var(--cta-bg)] text-[var(--cta-text)] shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LanguageIcon id={langId} />
              <span>{spec.label}</span>
            </button>
          );
        })}
      </div>

      <span className="font-mono text-xs text-[var(--text-muted)]">
        Shared execution state · switches preserve Step {stepNumber}
      </span>
    </div>
  );
});

interface ExecutionCodePanelProps {
  language: ExecutionLanguageId;
  langSpec: ExecutionLanguageSpec;
  activeLine: number;
  copied: boolean;
  onCopyCode: () => void;
}

export const ExecutionCodePanel = memo(function ExecutionCodePanel({
  language,
  langSpec,
  activeLine,
  copied,
  onCopyCode,
}: ExecutionCodePanelProps) {
  const tokenizedLines = useMemo(
    () =>
      langSpec.lines.map((line) => ({
        ...line,
        tokens: tokenizeCodeLine(line.code, language),
      })),
    [langSpec, language]
  );

  return (
    <article className="overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-code)] text-[#F8F7F2] shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <LanguageIcon id={language} />
          <span className="font-mono font-semibold text-[#C4B5FD]">
            {langSpec.filename}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-white/60">
            Line {activeLine}
          </span>
          <button
            type="button"
            onClick={onCopyCode}
            aria-label={`Copy ${langSpec.label} code`}
            className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:border-[#A78BFA] hover:bg-white/15"
          >
            {copied ? "Copied ✓" : "Copy Code"}
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {copied ? `${langSpec.label} code copied to clipboard.` : ""}
          </span>
        </div>
      </div>

      <pre
        aria-label={`${langSpec.label} Binary Search code with active execution line`}
        className="overflow-x-auto py-3 font-mono text-xs leading-6 sm:text-[13px]"
      >
        <code>
          {tokenizedLines.map((line) => {
            const isActive = line.lineNumber === activeLine;
            return (
              <div
                key={`${language}-${line.lineNumber}`}
                className={`flex items-center gap-3 px-4 transition-colors duration-150 ${
                  isActive
                    ? "border-l-4 border-[#A78BFA] bg-[#A78BFA]/20 text-white"
                    : "border-l-4 border-transparent"
                }`}
              >
                <span className="w-5 shrink-0 select-none text-right text-[11px] text-white/40">
                  {line.lineNumber}
                </span>
                <span
                  aria-hidden="true"
                  className="w-3 shrink-0 text-[10px] text-[#FDE7B0]"
                >
                  {isActive ? "▶" : ""}
                </span>
                <span className="whitespace-pre">
                  {line.tokens.map((tok, idx) => (
                    <span key={idx} className={TOKEN_CLASSES[tok.kind]}>
                      {tok.text}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </code>
      </pre>
    </article>
  );
});

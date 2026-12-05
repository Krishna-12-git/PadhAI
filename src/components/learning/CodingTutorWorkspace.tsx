"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { MAX_CODE_CHARS, MAX_MESSAGE_CHARS } from "@/lib/backend/coding-tutor-contract";
import { CodingTutorError, requestCodingTutor, type TutorContextMetadata } from "@/lib/frontend/coding-tutor-client";
import { TutorMessage, type ConversationEntry } from "./TutorMessage";

const ExecutionLabStage = dynamic(
  () => import("./ExecutionLabStage").then((module) => module.ExecutionLabStage),
  { loading: () => <p role="status" className="p-8 text-center">Loading Execution Lab…</p> }
);

const EMPTY_CONTEXT: TutorContextMetadata = { active: false, preset: false, switched: false };
const MAX_VISIBLE_ENTRIES = 48;
const STARTERS = [
  ["Understand recursion", "Explain how recursion works with a small example."],
  ["Work through an algorithm", "How should I approach finding duplicates in a list?"],
  ["Debug my code", "Can you help me figure out why my code behaves this way?"],
] as const;
const SECONDARY_BUTTON = "min-h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold hover:border-[var(--accent-lavender)] disabled:opacity-45";
const TEXTAREA = "block w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 py-2 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]";

export function CodingTutorWorkspace() {
  const [entries, setEntries] = useState<ConversationEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [code, setCode] = useState("");
  const [preset, setPreset] = useState(false);
  const [context, setContext] = useState(EMPTY_CONTEXT);
  const [showLab, setShowLab] = useState(false);
  const [pending, setPending] = useState<"discuss" | "get_solution" | "reset" | null>(null);
  const [error, setError] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [needsReset, setNeedsReset] = useState(false);
  const [scrollPaused, setScrollPaused] = useState(false);
  const session = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const resetting = useRef(false);
  const sequence = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const followLatest = useRef(true);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  useLayoutEffect(() => {
    if (log.current && followLatest.current) log.current.scrollTop = log.current.scrollHeight;
  }, [entries, pending, showLab]);

  const backToConversation = useCallback(() => setShowLab(false), []);

  async function run(action: "discuss" | "get_solution" | "reset") {
    if (Date.now() < retryAt) return;
    if (resetting.current) return;
    if (action !== "reset" && (request.current || needsReset)) return;
    if (action === "get_solution" && !context.active) return;
    if (action === "discuss" && !draft.trim()) return;

    const previousRequest = request.current;
    const controller = new AbortController();
    request.current = controller;
    resetting.current = action === "reset";
    previousRequest?.abort();
    const preserveDraft = Boolean(error) || needsReset || Boolean(previousRequest);
    setPending(action);
    setError("");

    try {
      const session_id = session.current ??= crypto.randomUUID();
      const result = await requestCodingTutor(action === "discuss"
        ? {
            action, session_id, message: draft,
            ...(code.trim() ? { code } : {}),
            ...(preset ? { preset: "binary-search-31" } : {}),
            ...(context.active ? { expect_active: true } : {}),
          }
        : { action, session_id }, controller.signal);
      if (request.current !== controller) return;

      if (result.mode === "reset") {
        session.current = null;
        setEntries([]);
        setContext(EMPTY_CONTEXT);
        setPreset(false);
        setShowLab(false);
        setNeedsReset(false);
        followLatest.current = true;
        setScrollPaused(false);
        if (!preserveDraft) {
          setDraft("");
          setCode("");
        }
        composer.current?.focus();
      } else if (result.mode === "discussion") {
        const learner: ConversationEntry = {
          id: ++sequence.current, mode: "learner", message: draft, code: code.trim() ? code : undefined,
        };
        const { context: nextContext, ...reply } = result;
        const mentor = { ...reply, id: ++sequence.current };
        setEntries((current) => [
          ...(nextContext.switched ? current.filter((entry) => entry.mode !== "solution") : current),
          learner, mentor,
        ].slice(-MAX_VISIBLE_ENTRIES));
        setContext(nextContext);
        setPreset(false);
        if (!nextContext.preset) setShowLab(false);
        setDraft((current) => current === draft ? "" : current);
        setCode((current) => current === code ? "" : current);
      } else {
        const entry = { ...result, id: ++sequence.current };
        setEntries((current) => [...current, entry].slice(-MAX_VISIBLE_ENTRIES));
      }
    } catch (failure) {
      if (request.current !== controller) return;
      if (action === "reset") setNeedsReset(true);
      if (failure instanceof CodingTutorError) {
        setError(failure.message);
        setRetryAt(failure.retryAt);
        if (failure.unavailable) {
          setNeedsReset(true);
          setContext(EMPTY_CONTEXT);
          setShowLab(false);
        }
      } else {
        setError("The connection was interrupted. Please try again.");
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        resetting.current = false;
        setPending(null);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run("discuss");
  }

  function chooseStarter(message: string, practice = false) {
    setPreset(practice);
    setDraft(message);
    composer.current?.focus();
  }

  if (showLab && context.preset) return <ExecutionLabStage onBackToGuidance={backToConversation} />;

  const busy = pending !== null;
  const throttled = Boolean(retryAt);

  return <section aria-labelledby="tutor-heading" className="hero-wash">
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-7 sm:px-8 sm:py-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
      <aside aria-label="Conversation controls" className="min-w-0 space-y-4 lg:pt-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-lavender-strong)]">Learning Lab</p>
          <h1 id="tutor-heading" className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Coding Tutor</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">Think through problems, ask for hints, and learn at your pace.</p>
        </div>
        <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
          <button type="button" className={SECONDARY_BUTTON} disabled={pending === "reset" || throttled}
            onClick={() => void run("reset")}>New Conversation</button>
          {context.preset && <button type="button" className={SECONDARY_BUTTON} disabled={busy}
            onClick={() => { setShowLab(true); window.scrollTo({ top: 0 }); }}>Open Execution Lab</button>}
        </div>
        {(context.topic || context.preset) && (
          <p dir="auto" className="break-words text-sm text-[var(--text-secondary)]">
            <span className="font-semibold">Current topic</span><br />{context.topic ?? "Binary Search practice"}
          </p>
        )}
      </aside>

      <div className="editorial-card min-w-0 overflow-hidden rounded-3xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3 sm:px-6">
          <h2 className="font-bold">Conversation</h2>
          <button type="button" className={`${SECONDARY_BUTTON} text-[var(--accent-lavender-strong)]`}
            disabled={!context.active || busy || needsReset || throttled}
            onClick={() => void run("get_solution")}>Get Solution</button>
        </div>

        {!context.active && !needsReset && <div className="p-4 sm:p-6">
          <h3 className="text-lg font-bold">Bring a question or pick a starting point</h3>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Paste a complete problem, share code, or tell PadhAI what you’ve tried.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {STARTERS.map(([label, message]) => <button key={label} type="button" className={SECONDARY_BUTTON}
              disabled={busy || needsReset} onClick={() => chooseStarter(message)}>{label}</button>)}
            <button type="button" className={SECONDARY_BUTTON} disabled={busy || needsReset}
              onClick={() => chooseStarter("Help me trace binary search to find 31.", true)}>Practice Binary Search</button>
          </div>
        </div>}

        <div ref={log} role="log" aria-label="Tutor conversation" aria-live="polite"
          tabIndex={entries.length ? 0 : undefined}
          onScroll={(event) => {
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
            followLatest.current = scrollHeight - scrollTop - clientHeight < 48;
            setScrollPaused(!followLatest.current);
          }}
          className={`max-h-[56svh] overflow-y-auto overscroll-contain ${entries.length ? "space-y-3 bg-[var(--bg-page)]/55 p-4 sm:p-6" : ""}`}>
          {entries.map((entry) => <TutorMessage key={entry.id} entry={entry} />)}
        </div>

        {scrollPaused && entries.length > 0 && <div className="flex justify-end px-4 pb-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={() => {
            followLatest.current = true;
            setScrollPaused(false);
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          }}>Jump to latest</button>
        </div>}

        <form onSubmit={submit} className="space-y-3 border-t border-[var(--border-hairline)] p-4 sm:p-5">
          {pending && <p role="status" className="text-sm font-medium text-[var(--accent-lavender-strong)]">
            {pending === "reset" ? "Starting a new conversation…" : pending === "get_solution" ? "Working through the solution…" : "PadhAI is thinking…"}
          </p>}
          {error && <p role="alert" className="rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-pink)] p-3 text-sm text-[var(--text-primary)]">
            {error}{throttled ? " Sending is paused until the retry window ends." : ""}
          </p>}
          {preset && <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-lavender-strong)]">
            Binary Search practice selected
            <button type="button" disabled={busy} onClick={() => setPreset(false)} className="min-h-9 rounded-lg px-2 underline">Remove preset</button>
          </div>}
          <label htmlFor="tutor-question" className="block text-sm font-semibold">Your message</label>
          <textarea ref={composer} id="tutor-question" rows={3} maxLength={MAX_MESSAGE_CHARS} readOnly={pending === "reset"}
            className={TEXTAREA} placeholder="What would you like to learn or solve today?"
            value={draft} onChange={(event) => setDraft(event.target.value)} />
          <details open={code ? true : undefined}>
            <summary className="w-fit cursor-pointer text-sm font-medium text-[var(--text-secondary)]">Attach source code</summary>
            <label htmlFor="tutor-code" className="sr-only">Source code to share</label>
            <textarea id="tutor-code" rows={5} maxLength={MAX_CODE_CHARS} readOnly={pending === "reset"} spellCheck={false}
              className={`${TEXTAREA} mt-2 font-mono text-sm`} placeholder="Paste multiline code here"
              value={code} onChange={(event) => setCode(event.target.value)} />
          </details>
          <div className="flex justify-end">
            <button type="submit" disabled={busy || needsReset || throttled || !draft.trim()}
              className="min-h-11 rounded-full bg-[var(--cta-bg)] px-5 py-2 text-sm font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)] disabled:opacity-45">Send message <span aria-hidden="true">↗</span></button>
          </div>
        </form>
      </div>
    </div>
  </section>;
}

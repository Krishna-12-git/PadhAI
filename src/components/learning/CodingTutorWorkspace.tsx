"use client";

import dynamic from "next/dynamic";
import type { AssessmentView } from "@/lib/assessment/contract";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { MAX_CODE_CHARS, MAX_MESSAGE_CHARS } from "@/lib/backend/coding-tutor-contract";
import { CodingTutorError, requestCodingTutor, type TutorContextMetadata } from "@/lib/frontend/coding-tutor-client";
import type { EditorDiscussion, TutorCodeInsertion } from "./editor/CodingEditorPanel";
import { dispatchWithMemory, rememberInBrowser } from "@/lib/learning-memory/storage";
import type { Memory } from "@/lib/learning-memory/model";
import { resumeMessage, selectContext, topicKey } from "@/lib/learning-memory/contract";
import { appendDictation } from "@/lib/frontend/speech-recognition";
import { useTutorPlayback } from "./voice/useTutorPlayback";
import { PlaybackControls } from "./voice/PlaybackControls";
import { VoiceInput } from "./voice/VoiceInput";
import { TutorMessage, type ConversationEntry } from "./TutorMessage";

const LearningDashboard = dynamic(() => import("./LearningDashboard").then((module) => module.LearningDashboard), {
  ssr: false, loading: () => <p role="status">Opening learning memory…</p>,
});
const AssessmentCard = dynamic(() => import("./assessment/AssessmentCard").then((module) => module.AssessmentCard));
const ExecutionLabStage = dynamic(
  () => import("./ExecutionLabStage").then((module) => module.ExecutionLabStage),
  { loading: () => <p role="status" className="p-8 text-center">Loading Binary Search Lab…</p> }
);

const CodingEditorPanel = dynamic(
  () => import("./editor/CodingEditorPanel").then((module) => module.CodingEditorPanel),
  { ssr: false, loading: () => <p role="status" className="p-6">Opening the code editor…</p> }
);

function boundedSplit(value: number) {
  return Math.max(35, Math.min(65, Math.round(value)));
}

const EMPTY_CONTEXT: TutorContextMetadata = { active: false, preset: false, switched: false };
const MAX_VISIBLE_ENTRIES = 48;
const STARTERS = [
  ["Understand recursion", "Explain how recursion works with a small example."],
  ["Work through an algorithm", "How should I approach finding duplicates in a list?"],
  ["Debug my code", "Can you help me figure out why my code behaves this way?"],
] as const;
const TEACHING_FOLLOW_UPS = [
  ["Explain more simply", "Please explain this more simply."],
  ["Use an example", "Please explain this with a small example."],
  ["Visualize this", "Please visualize this with a guided diagram."],
  ["Give me a hint", "Please give me one hint."],
  ["Go deeper", "Please explain this in more depth."],
  ["Try a practice question", "Please give me a practice question on this topic."],
] as const;
const LOCAL_FOLLOW_UPS = {
  "Hindi-Devanagari": [
    ["और आसान समझाएँ", "इसे और आसान शब्दों में समझाइए।"],
    ["छोटा उदाहरण", "एक छोटे उदाहरण से समझाइए।"],
    ["चित्र से समझाएँ", "कृपया इसे चित्र से समझाइए।"],
    ["एक संकेत", "एक संकेत दीजिए।"],
    ["और विस्तार", "इसे और विस्तार से समझाइए।"],
    ["अभ्यास करें", "अभ्यास प्रश्न दीजिए।"],
  ],
  "Hindi-Latin": [
    ["Aur aasan shabdon mein", "Ise aur aasan shabdon mein samjhaiye."],
    ["Chhota udaharan", "Ek chhote udaharan se samjhaiye."],
    ["Chitra se samjhein", "Please visualize this with a guided diagram."],
    ["Ek sanket", "Ek sanket dijiye."],
    ["Aur vistaar", "Ise aur vistaar se samjhaiye."],
    ["Abhyas karein", "Abhyas ke liye ek sawaal dijiye."],
  ],
  "Hinglish-Latin": [
    ["Simpler explanation", "Simple tareeke se samjhao."],
    ["Ek example", "Example se samjhao."],
    ["Diagram se dekhein", "Please visualize this with a guided diagram."],
    ["Ek hint", "Please give me one hint."],
    ["Aur detail", "Detail mein samjhao."],
    ["Practice karein", "Ek practice question do."],
  ],
} as const;
const SECONDARY_BUTTON = "min-h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold hover:border-[var(--accent-lavender)] disabled:opacity-45";
const TEXTAREA = "block w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 py-2 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]";

export function CodingTutorWorkspace() {
  const [dashboard, setDashboard] = useState(false);
  const [memoryWarning, setMemoryWarning] = useState(false);
  const [resume, setResume] = useState<{ key: string; generation: string; message: string }>();
  const memoryTrigger = useRef<HTMLButtonElement>(null);
  const [practice, setPractice] = useState<{ assessment: AssessmentView; sessionId: string } | null>(null);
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
  const [editorVisited, setEditorVisited] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [mobilePane, setMobilePane] = useState<"discussion" | "editor">("discussion");
  const [split, setSplit] = useState(51);
  const [editorScope, setEditorScope] = useState(0);
  const [topicStart, setTopicStart] = useState(0);
  const [insertion, setInsertion] = useState<TutorCodeInsertion | null>(null);
  const [scrollPaused, setScrollPaused] = useState(false);
  const session = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const resetting = useRef(false);
  const sequence = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const cancelVoice = useRef<(() => void) | null>(null);
  const interruptDictation = useCallback(() => cancelVoice.current?.(), []);
  const playback = useTutorPlayback(interruptDictation);
  const insertDictation = useCallback((text: string) => {
    setResume(undefined);
    setDraft((current) => appendDictation(current, text, MAX_MESSAGE_CHARS));
  }, []);
  const editorTrigger = useRef<HTMLButtonElement>(null);
  const editorRegion = useRef<HTMLDivElement>(null);
  const editorFocusRequested = useRef(false);
  const drag = useRef<{ id: number; x: number; split: number; width: number } | null>(null);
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
  }, [entries, pending, showLab, editorOpen, expanded, mobilePane]);

  const backToConversation = useCallback(() => setShowLab(false), []);

  useLayoutEffect(() => {
    if (!editorFocusRequested.current) return;
    editorFocusRequested.current = false;
    if (editorOpen) editorRegion.current?.focus();
    else editorTrigger.current?.focus();
  }, [editorOpen, insertion, mobilePane]);

  const openEditor = useCallback(() => {
    editorFocusRequested.current = true;
    setEditorVisited(true);
    setEditorOpen(true);
    setMobilePane("editor");
  }, []);
  const collapseEditor = useCallback(() => {
    editorFocusRequested.current = true;
    drag.current = null;
    setEditorOpen(false);
    setExpanded(false);
    setMobilePane("discussion");
  }, []);
  const offerInsertion = useCallback((candidate: TutorCodeInsertion) => {
    setInsertion(candidate);
    openEditor();
  }, [openEditor]);

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || drag.current) return;
    const handle = event.currentTarget;
    const width = (handle.parentElement?.getBoundingClientRect().width ?? 0)
      - handle.getBoundingClientRect().width;
    if (width <= 0) return;
    handle.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, split, width };
  }

  function resizeWithPointer(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (start?.id !== event.pointerId) return;
    setSplit(boundedSplit(start.split + (100 * (event.clientX - start.x)) / start.width));
  }

  function endResize(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const adjustment = { ArrowLeft: -3, ArrowRight: 3, Home: -100, End: 100 }[event.key];
    if (adjustment === undefined) return;
    event.preventDefault();
    setSplit((value) => boundedSplit(value + adjustment));
  }

  async function run(action: "discuss" | "get_solution" | "reset", fromEditor?: EditorDiscussion): Promise<boolean> {
    if (Date.now() < retryAt) return false;
    if (resetting.current) return false;
    if (action !== "reset" && (request.current || needsReset)) return false;
    if (action === "get_solution" && !context.active) return false;
    const message = fromEditor?.message ?? draft;
    const submittedCode = fromEditor?.code ?? code;
    if (action === "discuss" && (!message.trim() || submittedCode.length > MAX_CODE_CHARS)) return false;

    cancelVoice.current?.();
    if (action === "reset") playback.clear();
    const previousRequest = request.current;
    const controller = new AbortController();
    request.current = controller;
    resetting.current = action === "reset";
    previousRequest?.abort();
    const preserveDraft = Boolean(error) || needsReset || Boolean(previousRequest);
    setPending(action);
    setError("");
    if (fromEditor) {
      setExpanded(false);
      setMobilePane("discussion");
    }

    try {
      let ticket: string | undefined;
      let session_id: string;
      const requestTutor = (saved?: Memory) => {
        ticket = saved?.generation;
        const resumeMatches = !fromEditor && !submittedCode.trim() && !preset && !context.active &&
          resume?.message === message && ticket && resume.generation === ticket;
        const topic = resumeMatches ? saved?.topics.find((item) => topicKey(item.label) === resume.key
          && resumeMessage(item.label, saved.preferences) === message) : undefined;
        session_id = topic ? (session.current = crypto.randomUUID()) : session.current ??= crypto.randomUUID();
        return requestCodingTutor(action === "discuss"
          ? {
              action, session_id, message,
              ...(ticket ? { remember: true as const } : {}),
              ...(topic && saved ? { resume_memory: selectContext(topic, saved.preferences) } : {}),
              ...(submittedCode.trim() ? { code: submittedCode } : {}),
              ...(fromEditor ? { code_language: fromEditor.language } : {}),
              ...(fromEditor?.walkthrough ? { walkthrough: true } : {}),
              ...(preset && !fromEditor ? { preset: "binary-search-31" } : {}),
              ...(context.active ? { expect_active: true } : {}),
            }
          : { action, session_id }, controller.signal);
      };
      const result = await (action === "discuss" ? dispatchWithMemory(controller.signal, requestTutor) : requestTutor());
      if (request.current !== controller) return false;

      if (result.mode === "reset") {
        session.current = null;
        setResume(undefined);
        setEntries([]);
        setPractice(null);
        setContext(EMPTY_CONTEXT);
        setPreset(false);
        setShowLab(false);
        setNeedsReset(false);
        setEditorScope((value) => value + 1);
        setTopicStart(0);
        setInsertion(null);
        followLatest.current = true;
        setScrollPaused(false);
        if (!preserveDraft) {
          setDraft("");
          setCode("");
        }
        composer.current?.focus();
      } else if (result.mode === "discussion") {
        const learner: ConversationEntry = {
          id: ++sequence.current, mode: "learner", message, code: submittedCode.trim() ? submittedCode : undefined,
        };
        const { context: nextContext, assessment: practice, memoryEvent, ...reply } = result;
        if (ticket) rememberInBrowser(ticket, memoryEvent, () => setMemoryWarning(true));
        setResume(undefined);
        if (practice || nextContext.switched) setPractice(practice ? { assessment: practice, sessionId: session_id! } : null);
        const mentor = { ...reply, id: ++sequence.current };
        setEntries((current) => [
          ...(nextContext.switched ? current.filter((entry) => entry.mode !== "solution") : current),
          learner, mentor,
        ].slice(-MAX_VISIBLE_ENTRIES));
        setContext(nextContext);
        if (!fromEditor || nextContext.active) setPreset(false);
        if (!nextContext.preset) setShowLab(false);
        if (nextContext.switched) {
          playback.clear();
          setTopicStart(mentor.id);
          setEditorScope((value) => value + 1);
          setInsertion(null);
        }
        if (!fromEditor) {
          setDraft((current) => current === draft ? "" : current);
          setCode((current) => current === code ? "" : current);
        }
      } else if (result.mode === "solution") {
        const entry = { ...result, id: ++sequence.current };
        setEntries((current) => [...current, entry].slice(-MAX_VISIBLE_ENTRIES));
      }
      return true;
    } catch (failure) {
      if (request.current !== controller) return false;
      if (action === "reset") setNeedsReset(true);
      if (failure instanceof CodingTutorError) {
        setError(failure.message);
        setRetryAt(failure.retryAt);
        if (failure.unavailable) {
          setNeedsReset(true);
          setPractice(null);
          setContext(EMPTY_CONTEXT);
          setShowLab(false);
        }
      } else {
        setError("The connection was interrupted. Please try again.");
      }
      return false;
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
    cancelVoice.current?.();
    setPreset(practice);
    setDraft(message);
    composer.current?.focus();
  }

  function closeDashboard() {
    setDashboard(false);
    window.requestAnimationFrame(() => memoryTrigger.current?.focus());
  }

  async function prepareResume(key: string, generation: string, label: string, preferences: Memory["preferences"]) {
    if (request.current || draft.trim() || code.trim()) return;
    closeDashboard();
    if ((session.current || needsReset) && !await run("reset")) return;
    cancelVoice.current?.();
    const message = resumeMessage(label, preferences);
    setResume({ key, generation, message });
    setPreset(false);
    setExpanded(false);
    setMobilePane("discussion");
    setDraft(message);
    window.requestAnimationFrame(() => composer.current?.focus());
  }

  const labVisible = showLab && context.preset;

  const busy = pending !== null;
  const throttled = Boolean(retryAt);

  return <>
    {labVisible && <ExecutionLabStage onBackToGuidance={backToConversation} />}
    <section hidden={labVisible} aria-labelledby="tutor-heading" className="hero-wash">
    <div className={`mx-auto grid gap-5 px-4 py-7 sm:px-8 sm:py-10 ${editorOpen
      ? "max-w-[96rem]" : "max-w-6xl lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8"}`}>
      <aside aria-label="Conversation controls" className={`min-w-0 space-y-4 ${editorOpen ? "lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-6 lg:space-y-0" : "lg:pt-4"}`}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-lavender-strong)]">Learning Lab</p>
          <h1 id="tutor-heading" className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Coding Tutor</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">Think through problems, ask for hints, and learn at your pace.</p>
        </div>
        <div className={`flex flex-wrap gap-2 ${editorOpen ? "" : "lg:flex-col lg:items-start"}`}>
          {!editorOpen && <button ref={editorTrigger} type="button" className={SECONDARY_BUTTON} onClick={openEditor}>Open code editor</button>}
          <button type="button" className={SECONDARY_BUTTON} disabled={pending === "reset" || throttled}
            onClick={() => void run("reset")}>New Conversation</button>
          <button ref={memoryTrigger} type="button" className={SECONDARY_BUTTON} aria-haspopup="dialog"
            onClick={() => setDashboard(true)}>Learning memory</button>
          {context.preset && <button type="button" className={SECONDARY_BUTTON} disabled={busy}
            onClick={() => { playback.clear(); cancelVoice.current?.(); setShowLab(true); window.scrollTo({ top: 0 }); }}>Open Binary Search Lab</button>}
        </div>
        {(context.topic || context.preset) && (
          <p dir="auto" className="break-words text-sm text-[var(--text-secondary)]">
            <span className="font-semibold">Current topic</span><br />{context.topic ?? "Binary Search practice"}
          </p>
        )}
        {memoryWarning && <p role="status" className="text-sm">Learning progress could not be saved. Tutoring is still available.</p>}
        {dashboard && <LearningDashboard onClose={closeDashboard} onResume={(key, generation, label, preferences) => void prepareResume(key, generation, label, preferences)}
          resumeBlocked={busy || throttled || Boolean(draft.trim() || code.trim())} />}
      </aside>

      {editorOpen && !expanded && <div role="group" aria-label="Workspace view" className="flex gap-2 lg:hidden">
        <button type="button" className={`${SECONDARY_BUTTON} aria-pressed:border-[var(--accent-lavender)] aria-pressed:bg-[var(--accent-lavender-soft)]`} aria-pressed={mobilePane === "discussion"}
          onClick={() => setMobilePane("discussion")}>Discussion</button>
        <button type="button" className={`${SECONDARY_BUTTON} aria-pressed:border-[var(--accent-lavender)] aria-pressed:bg-[var(--accent-lavender-soft)]`} aria-pressed={mobilePane === "editor"}
          onClick={() => setMobilePane("editor")}>Editor</button>
      </div>}

      <div className={editorOpen && !expanded ? "min-w-0 lg:grid lg:grid-cols-[minmax(0,var(--discussion-width))_1.25rem_minmax(0,var(--editor-width))] lg:items-start" : "min-w-0"}
        style={{ "--discussion-width": `${split}fr`, "--editor-width": `${100 - split}fr` } as CSSProperties}>
      <div className={`editorial-card min-w-0 overflow-hidden rounded-3xl shadow-sm ${expanded
        ? "hidden" : editorOpen && mobilePane === "editor" ? "hidden lg:block" : ""}`}>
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
          {entries.map((entry) => <TutorMessage key={entry.id} entry={entry} canPlayVisualization={entry.id >= topicStart && !labVisible} onOfferInsertion={entry.id >= topicStart ? offerInsertion : undefined}
            onListen={playback.supported && entry.id >= topicStart && !labVisible ? playback.play : undefined} />)}
        </div>

        {scrollPaused && entries.length > 0 && <div className="flex justify-end px-4 pb-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={() => {
            followLatest.current = true;
            setScrollPaused(false);
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          }}>Jump to latest</button>
        </div>}

        {practice && pending !== "reset" && !needsReset && <AssessmentCard
          assessment={practice.assessment} sessionId={practice.sessionId} busy={busy || throttled}
          onChange={(next) => setPractice((current) => current?.assessment.id === practice.assessment.id
            ? next ? { ...current, assessment: next } : null : current)}
          onRetry={(concept) => {
            setDraft((current) => {
              const prompt = `Please give me another practice question on ${concept}.`;
              const next = current ? `${prompt}\n${current}` : prompt;
              return next.length <= MAX_MESSAGE_CHARS ? next : current;
            });
            composer.current?.focus();
          }} />}
        <div className="px-4 empty:hidden sm:px-5">{playback.entry
          ? <PlaybackControls playback={playback} />
          : <p className="py-1 text-xs text-[var(--text-secondary)]">{playback.supported
            ? "Listen uses a matching browser voice marked as local, when available."
            : "Tutor audio is unavailable here. All replies remain available as text."}</p>}</div>
        <form onSubmit={submit} className="space-y-3 border-t border-[var(--border-hairline)] p-4 sm:p-5">
          {pending && <p role="status" className="text-sm font-medium text-[var(--accent-lavender-strong)]">
            {pending === "reset" ? "Starting a new conversation…" : pending === "get_solution" ? "Working through the solution…" : "PadhAI is thinking…"}
          </p>}
          {error && <p role="alert" className="rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-pink)] p-3 text-sm text-[var(--text-primary)]">
            {error}{throttled ? " Sending is paused until the retry window ends." : ""}
          </p>}
          {preset && <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-lavender-strong)]">
            Binary Search practice selected
            <button type="button" disabled={busy} onClick={() => { cancelVoice.current?.(); setPreset(false); }} className="min-h-9 rounded-lg px-2 underline">Remove preset</button>
          </div>}
          <label htmlFor="tutor-question" className="block text-sm font-semibold">Your message</label>
          <textarea ref={composer} id="tutor-question" rows={3} maxLength={MAX_MESSAGE_CHARS} readOnly={pending === "reset"}
            className={TEXTAREA} placeholder="What would you like to learn or solve today?"
            value={draft} onChange={(event) => { setResume(undefined); setDraft(event.target.value); }} />
          {resume && resume.message === draft && !code.trim() && !preset && <p role="status" className="text-sm text-[var(--text-secondary)]">
            Send this prepared message to resume using your saved objective and preferences if memory is still enabled. Editing the message sends an ordinary discussion instead.
          </p>}
          {context.active && <details className="space-y-2">
            <summary className="w-fit cursor-pointer text-sm font-medium text-[var(--text-secondary)]">Ways to follow up</summary>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Teaching follow-ups">
              {(context.language && context.language !== "English-Latin" ? LOCAL_FOLLOW_UPS[context.language] : TEACHING_FOLLOW_UPS).map(([label, message]) => <button key={label} type="button"
                className={SECONDARY_BUTTON} disabled={busy || needsReset || draft.length + message.length + 1 > MAX_MESSAGE_CHARS}
                onClick={() => {
                  setDraft((current) => current ? `${message}\n${current}` : message);
                  composer.current?.focus();
                }}>{label}</button>)}
            </div>
          </details>}
          {!labVisible && !expanded && <VoiceInput ref={cancelVoice} disabled={busy || needsReset}
            hideOnMobile={editorOpen && mobilePane === "editor"} onBeforeStart={playback.clear} onFinal={insertDictation} />}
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

      {editorOpen && !expanded && <div role="separator" aria-label="Resize discussion and editor panels"
        aria-orientation="vertical" aria-valuemin={35} aria-valuemax={65} aria-valuenow={split}
        tabIndex={0} className="workspace-divider hidden lg:block"
        onKeyDown={resizeWithKeyboard}
        onPointerDown={startResize}
        onPointerMove={resizeWithPointer}
        onPointerUp={(event) => { resizeWithPointer(event); endResize(event); }}
        onPointerCancel={endResize}
        onLostPointerCapture={(event) => { if (drag.current?.id === event.pointerId) drag.current = null; }} />}

      {editorVisited && <div ref={editorRegion} tabIndex={-1} hidden={!editorOpen} className={`min-w-0 ${editorOpen && !expanded && mobilePane === "discussion" ? "hidden lg:block" : ""}`}>
        <CodingEditorPanel scope={editorScope} busy={busy || needsReset || throttled} expanded={expanded}
          insertion={insertion}
          onToggleExpanded={() => { setExpanded((value) => !value); setMobilePane("editor"); }}
          onCollapse={collapseEditor}
          onDismissInsertion={() => setInsertion(null)}
          onDiscuss={(input) => run("discuss", input)} />
      </div>}
      </div>
    </div>
    </section>
  </>;
}

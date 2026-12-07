"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { PadhAILogo, PadhAILogoIcon } from "@/components/brand/PadhAILogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { resumeMessage, topicKey } from "@/lib/learning-memory/contract";
import { browserMemory, rememberInBrowser } from "@/lib/learning-memory/storage";
import { asksCompleteAnswer, MAX_QUESTION, type Turn, type TutorMode, type WorkerReply } from "@/lib/local-tutor/contract";
import { browserCanRunTutor, createTutorWorker } from "@/lib/local-tutor/runtime";

const LearningDashboard = dynamic(() => import("./LearningDashboard").then((mod) => mod.LearningDashboard));
const button = "min-h-11 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)] disabled:opacity-50";
type Chat = { id: number; title: string; turns: (Turn & { solution?: boolean })[]; draft: string };
type Phase = "checking" | "unsupported" | "idle" | "loading" | "ready";
type Pending = { id: number; chat: number; mode: TutorMode; ticket?: string; timer: number };

export function ConversationTutor() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [chats, setChats] = useState<Chat[]>([{ id: 0, title: "New chat", turns: [], draft: "" }]);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState<number>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const worker = useRef<ReturnType<typeof createTutorWorker> | null>(null);
  const pending = useRef<Pending | null>(null);
  const sequence = useRef(0);
  const loadTimer = useRef<number | undefined>(undefined);
  const composer = useRef<HTMLTextAreaElement>(null);
  const chat = chats.find(({ id }) => id === active)!;
  const lastQuestion = chat.turns.findLast(({ role }) => role === "user")?.content;

  useEffect(() => {
    let mounted = true;
    void browserCanRunTutor().catch(() => false).then((supported) => {
      if (mounted) setPhase(supported ? "idle" : "unsupported");
    });
    void browserMemory.enableForNewLearner().catch(() => {});
    return () => {
      mounted = false;
      worker.current?.dispose();
      worker.current = null;
      window.clearTimeout(loadTimer.current);
      window.clearTimeout(pending.current?.timer);
      pending.current = null;
    };
  }, []);

  function patch(id: number, update: (entry: Chat) => Chat) {
    setChats((entries) => entries.map((entry) => entry.id === id ? update(entry) : entry));
  }

  function resetWorker(message: string) {
    worker.current?.dispose();
    worker.current = null;
    window.clearTimeout(loadTimer.current);
    window.clearTimeout(pending.current?.timer);
    pending.current = null;
    setBusy(false);
    setProgress(undefined);
    setPhase("idle");
    setNotice(message);
  }

  function onWorkerMessage(value: WorkerReply) {
    if (value.type === "ready") {
      window.clearTimeout(loadTimer.current);
      setPhase("ready");
      setNotice("");
      return;
    }
    if (value.type === "progress") {
      setProgress(value.percent);
      return;
    }
    if (value.type === "error" && value.id === undefined) {
      resetWorker(value.message);
      return;
    }
    const request = pending.current;
    if (!request || value.id !== request.id) return;
    window.clearTimeout(request.timer);
    pending.current = null;
    setBusy(false);
    if (value.type === "error") {
      setNotice(value.message);
      return;
    }
    const { prose, topic } = value.reply;
    patch(request.chat, (entry) => ({
      ...entry,
      turns: [...entry.turns, { role: "assistant" as const, content: prose, solution: request.mode === "solution" }].slice(-80),
    }));
    if (request.ticket && topic) {
      rememberInBrowser(request.ticket, { id: crypto.randomUUID(), topic });
    }
  }

  function load() {
    if (phase !== "idle" || worker.current) return;
    setNotice("");
    try {
      worker.current = createTutorWorker(onWorkerMessage, () => resetWorker("The model worker stopped unexpectedly. Try loading it again."));
      setPhase("loading");
      loadTimer.current = window.setTimeout(() => resetWorker("Loading timed out. Try again with a stable connection."), 600_000);
      worker.current.send({ type: "load" });
    } catch {
      resetWorker("This browser could not start the model worker.");
    }
  }

  function newChat() {
    if (!chat.turns.length && !chat.draft) return composer.current?.focus();
    const id = ++sequence.current;
    setChats((entries) => [...entries, { id, title: "New chat", turns: [], draft: "" }].slice(-12));
    setActive(id);
    setNotice("");
    composer.current?.focus();
  }

  function generate(mode: TutorMode) {
    if (phase !== "ready" || pending.current || !worker.current) return;
    const question = (mode === "solution" ? lastQuestion : chat.draft)?.trim();
    if (!question) return;
    setNotice("");
    const history = mode === "solution" ? chat.turns.slice(0, chat.turns.findLastIndex((turn) => turn.role === "user")) : chat.turns;
    if (mode === "discussion") {
      patch(active, (entry) => ({
        ...entry, draft: "", title: entry.turns.length ? entry.title : question.replace(/\s+/g, " ").slice(0, 48),
        turns: [...entry.turns, { role: "user" as const, content: question }].slice(-80),
      }));
      if (asksCompleteAnswer(question)) {
        setNotice("Use Get Solution when you want a worked answer, or ask for a hint to keep working through it.");
        return;
      }
    }
    const memory = browserMemory.read().memory;
    const preferences = memory?.enabled ? memory.preferences : undefined;
    const id = ++sequence.current;
    setBusy(true);
    pending.current = {
      id, chat: active, mode, ticket: memory?.enabled ? memory.generation : undefined,
      timer: window.setTimeout(() => resetWorker("Local generation timed out. Reload the model and try a shorter question."), 180_000),
    };
    worker.current.send({
      type: "generate", id, mode, question, history: history.slice(-8),
      preference: preferences ? Object.values(preferences).join(", ") : undefined,
    });
  }

  return <div className="min-h-dvh bg-[var(--bg-page)] text-[var(--text-primary)] md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
    <aside className="min-w-0 border-b border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 md:border-b-0 md:border-r md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><PadhAILogo /><ThemeToggle /></div>
      <nav aria-label="Conversations" className="mt-3 space-y-2 md:mt-8">
        <button className={button + " w-full text-left"} onClick={newChat}>New Chat</button>
        {chats.some((entry) => entry.turns.length > 0) && <details open>
          <summary className="min-h-11 cursor-pointer py-2 text-sm">Chat history · this tab</summary>
          <ul className="max-h-56 space-y-1 overflow-auto">
            {chats.map((entry) => <li key={entry.id}><button aria-current={entry.id === active ? "true" : undefined}
              className={button + " w-full truncate text-left aria-current:bg-[var(--bg-surface-alt)]"}
              onClick={() => { setActive(entry.id); setNotice(""); }}>{entry.title}</button></li>)}
          </ul>
        </details>}
      </nav>
      <button className={button + " mt-3"} onClick={() => setMemoryOpen(true)}>Learning memory</button>
      <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">Short topic labels and teaching preferences can be saved in this browser by default. Pause or delete them in Learning memory.</p>
    </aside>

    <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-[74dvh] w-full min-w-0 max-w-4xl flex-col px-4 py-6 sm:px-8 md:min-h-dvh">
      {!chat.turns.length && <div className="my-auto py-12 text-center">
        <PadhAILogoIcon className="mx-auto mb-5 size-14" />
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">What would you like to learn?</h1>
        <p className="mx-auto mt-3 max-w-md text-[var(--text-secondary)]">Ask an educational question or work through an idea together.</p>
      </div>}
      {chat.turns.length > 0 && <section aria-label="Conversation" role="log" className="flex flex-1 flex-col gap-6 pb-8">
        {chat.turns.map((turn, index) => <article key={index}
          className={turn.role === "user" ? "ml-auto max-w-[88%] rounded-2xl bg-[var(--bg-surface-alt)] px-4 py-3" : "min-w-0"}>
          <h2 className="mb-1 text-xs font-semibold text-[var(--text-secondary)]">{turn.role === "user" ? "You" : turn.solution ? "PadhAI · Worked solution" : "PadhAI"}</h2>
          <p dir="auto" className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{turn.content}</p>
        </article>)}
      </section>}
      <form className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3" onSubmit={(event) => { event.preventDefault(); generate("discussion"); }}>
        <label htmlFor="tutor-question" className="sr-only">Ask PadhAI</label>
        <textarea id="tutor-question" ref={composer} rows={3} maxLength={MAX_QUESTION}
          placeholder="Ask PadhAI…" value={chat.draft} onChange={(event) => {
            const draft = event.target.value;
            patch(active, (entry) => ({ ...entry, draft }));
          }}
          className="w-full resize-y rounded-lg bg-transparent p-2 focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)]" />
        <div className="flex flex-wrap gap-2">
          {phase === "idle" && <button type="button" className={button} onClick={load}>Load on-device tutor</button>}
          {phase === "ready" && <button type="submit" className={button + " bg-[var(--bg-surface-alt)]"} disabled={busy || !chat.draft.trim()}>Send</button>}
          {phase === "ready" && lastQuestion && <button type="button" className={button} disabled={busy} onClick={() => generate("solution")}>Get Solution</button>}
          {(busy || phase === "loading") && <button type="button" className={button}
            onClick={() => resetWorker("Stopped. Load the tutor to continue; downloaded files may be cached.")}>Stop</button>}
        </div>
        <p role="status" className="mt-2 text-sm text-[var(--text-secondary)]">{notice || {
          checking: "Checking browser support…",
          unsupported: "On-device tutoring needs a secure browser with WebGPU and 16-bit shader support. This browser could not provide them.",
          idle: "The first load downloads about 1.44 GB of model files. Questions are processed on this device.",
          loading: progress === undefined ? "Loading the on-device model…" : `Downloading model weights: ${progress}%`,
          ready: busy ? "PadhAI is thinking on this device…" : "On-device tutor ready.",
        }[phase]}</p>
      </form>
    </main>
    {memoryOpen && <LearningDashboard localTutor onClose={() => setMemoryOpen(false)} resumeBlocked={busy}
      onResume={(key, generation, label, preferences) => {
        const current = browserMemory.read().memory;
        if (!current?.enabled || current.generation !== generation || !current.topics.some((topic) => topicKey(topic.label) === key)) return;
        const draft = resumeMessage(label, preferences);
        patch(active, (entry) => ({ ...entry, draft: [entry.draft, draft].filter(Boolean).join("\n\n").slice(0, MAX_QUESTION) }));
        setMemoryOpen(false);
        window.requestAnimationFrame(() => composer.current?.focus());
      }} />}
  </div>;
}

"use client";

import dynamic from "next/dynamic";
import Script from "next/script";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PadhAIIntelligenceOrb } from "@/components/brand/PadhAIIntelligenceOrb";
import { PadhAILogo, PadhAILogoIcon } from "@/components/brand/PadhAILogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { resumeMessage, topicKey } from "@/lib/learning-memory/contract";
import { browserMemory, rememberInBrowser } from "@/lib/learning-memory/storage";
import { asksCompleteAnswer, MAX_QUESTION, type Turn, type TutorMode, type WorkerReply } from "@/lib/local-tutor/contract";
import { browserCanRunTutor, createTutorWorker } from "@/lib/local-tutor/runtime";
import { APP_TAGLINE } from "@/lib/shared/constants";
import { AmbientBackground } from "./AmbientBackground";
import styles from "./ConversationTutor.module.css";

const LearningDashboard = dynamic(() => import("./LearningDashboard").then((mod) => mod.LearningDashboard));
const ConversationMarkdown = dynamic(() => import("./ConversationMarkdown").then((mod) => mod.ConversationMarkdown));

const icons = {
  panel: "M3 5h18v14H3zM9 5v14",
  plus: "M12 5v14M5 12h14",
  close: "m6 6 12 12M18 6 6 18",
  chat: "M4 5h16v11H9l-5 4z",
  settings: "M4 7h9m4 0h3M4 17h3m4 0h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
  concept: "M9 19h6m-5 3h4M9 16c0-3-3-3-3-7a6 6 0 1 1 12 0c0 4-3 4-3 7z",
  solve: "M12 22a10 10 0 1 1 10-10M12 18a6 6 0 1 1 6-6m-6 2a2 2 0 1 1 2-2m1 6 2 2 5-6",
  visual: "M3 5h6v6H3zM15 13h6v6h-6zM9 8h5a4 4 0 0 1 4 4v1",
  practice: "M9 5H5v16h14V5h-4m-6-2h6v4H9zm0 11 2 2 4-5",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  send: "M12 19V5m-6 6 6-6 6 6",
  chip: "M7 7h10v10H7zm3 3h4v4h-4zM9 3v4m6-4v4M9 17v4m6-4v4M3 9h4m-4 6h4m10-6h4m-4 6h4",
} as const;

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" width="19" height="19"><path d={icons[name]} /></svg>;
}

const starters = [
  { title: "Understand a concept", description: "Make difficult ideas simple", icon: "concept", prompt: "Help me understand " },
  { title: "Solve a problem", description: "Think through it together", icon: "solve", prompt: "Guide me through this problem with hints: " },
  { title: "Visualize a concept", description: "See how things actually work", icon: "visual", prompt: "Describe a simple sketch I can draw to understand " },
  { title: "Test my knowledge", description: "Learn by practicing", icon: "practice", prompt: "Ask me one practice question about " },
] as const;

type Chat = { id: number; title: string; turns: (Turn & { solution?: boolean })[]; draft: string };
type Phase = "checking" | "unsupported" | "idle" | "loading" | "ready";
type Pending = { id: number; chat: number; mode: TutorMode; ticket?: string; timer: number };

export function ConversationTutor({ hostedBeta, publicBetaSiteKey, privacyEmail }: {
  hostedBeta?: "locked" | "ready"; publicBetaSiteKey?: string; privacyEmail?: string;
} = {}) {
  const [phase, setPhase] = useState<Phase>(hostedBeta === "ready" ? "ready" : "checking");
  const hostedRequest = useRef<AbortController | null>(null);
  const [consented, setConsented] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [chats, setChats] = useState<Chat[]>([{ id: 0, title: "New chat", turns: [], draft: "" }]);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState<number>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const drawerOpener = useRef<HTMLButtonElement>(null);
  const settingsReturnFocus = useRef<HTMLButtonElement | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const worker = useRef<ReturnType<typeof createTutorWorker> | null>(null);
  const pending = useRef<Pending | null>(null);
  const sequence = useRef(0);
  const loadTimer = useRef<number | undefined>(undefined);
  const composer = useRef<HTMLTextAreaElement>(null);
  const chat = chats.find(({ id }) => id === active)!;
  const lastQuestion = chat.turns.findLast(({ role }) => role === "user")?.content;

  useEffect(() => {
    let mounted = true;
    if (!hostedBeta) void browserCanRunTutor().catch(() => false).then((supported) => {
      if (mounted) setPhase(supported ? "idle" : "unsupported");
    });
    const desktop = window.matchMedia?.("(min-width: 800px)");
    const closeDesktopDrawer = (event: MediaQueryListEvent) => {
      if (event.matches && drawer.current?.open) drawer.current.close();
    };
    desktop?.addEventListener("change", closeDesktopDrawer);
    void browserMemory.enableForNewLearner().catch(() => {});
    return () => {
      mounted = false;
      desktop?.removeEventListener("change", closeDesktopDrawer);
      hostedRequest.current?.abort();
      worker.current?.dispose();
      worker.current = null;
      window.clearTimeout(loadTimer.current);
      window.clearTimeout(pending.current?.timer);
      pending.current = null;
    };
  }, [hostedBeta]);

  useLayoutEffect(() => {
    const field = composer.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [chat.draft]);

  useEffect(() => {
    const scroll = viewport.current;
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }, [active, chat.turns.length, busy]);

  function patch(id: number, update: (entry: Chat) => Chat) {
    setChats((entries) => entries.map((entry) => entry.id === id ? update(entry) : entry));
  }

  function resetWorker(message: string) {
    hostedRequest.current?.abort();
    hostedRequest.current = null;
    worker.current?.dispose();
    worker.current = null;
    window.clearTimeout(loadTimer.current);
    window.clearTimeout(pending.current?.timer);
    pending.current = null;
    setBusy(false);
    setProgress(undefined);
    setPhase(hostedBeta === "ready" ? "ready" : "idle");
    setNotice(message);
  }

  function onWorkerMessage(value: WorkerReply) {
    if (value.type === "ready") {
      window.clearTimeout(loadTimer.current);
      setPhase("ready");
      setSetupOpen(false);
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
    setSetupOpen(true);
    try {
      worker.current = createTutorWorker(onWorkerMessage, () => resetWorker("The model worker stopped unexpectedly. Try loading it again."));
      setPhase("loading");
      loadTimer.current = window.setTimeout(() => resetWorker("Loading timed out. Try again with a stable connection."), 600_000);
      worker.current.send({ type: "load" });
    } catch {
      resetWorker("This browser could not start the model worker.");
    }
  }

  async function redeemInvite(form: HTMLFormElement) {
    const fields = new FormData(form);
    setRedeeming(true);
    setNotice("");
    try {
      const response = await fetch("/api/beta", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(publicBetaSiteKey
          ? { action: "join", challenge: String(fields.get("cf-turnstile-response") ?? ""), consent: fields.has("consent") }
          : { action: "invite", code: String(fields.get("invite") ?? "").trim(), consent: fields.has("consent") }),
      });
      if (response.ok) { window.location.reload(); return; }
      setNotice(publicBetaSiteKey ? "Beta access could not be verified. Try the challenge again." : "This invite is unavailable or the beta is paused.");
    } catch {
      setNotice("The beta is temporarily unavailable.");
    } finally {
      if (publicBetaSiteKey) (window as Window & { turnstile?: { reset: () => void } }).turnstile?.reset();
      setRedeeming(false);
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
    if (phase !== "ready" || pending.current || (!worker.current && hostedBeta !== "ready")) return;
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
      timer: window.setTimeout(() => resetWorker(hostedBeta
        ? "The tutor timed out. Your conversation is still here."
        : "Local generation timed out. Reload the model and try a shorter question."), hostedBeta ? 40_000 : 180_000),
    };
    if (hostedBeta === "ready") {
      const controller = new AbortController();
      hostedRequest.current = controller;
      // Send only this conversation; saved preferences and memory never travel.
      const context = history.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 800) }));
      void fetch("/api/beta", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "chat", mode, question, history: context }), signal: controller.signal,
      }).then(async (response) => {
        const reply = await response.json();
        if (response.ok && typeof reply.prose === "string") onWorkerMessage({ type: "result", id, reply });
        else onWorkerMessage({ type: "error", id, message: response.status === 429
          ? "The hosted beta is busy or has reached its usage limit. Please try later."
          : response.status === 403 ? "Hosted beta access expired or is paused. Refresh to check access."
          : response.status === 422 ? "The tutor did not finish a worked answer. Try Get Solution again later."
          : "The hosted tutor could not reply. Your conversation is still here." });
      }).catch(() => {
        if (!controller.signal.aborted) onWorkerMessage({ type: "error", id, message: "The hosted tutor is temporarily unavailable." });
      }).finally(() => { if (hostedRequest.current === controller) hostedRequest.current = null; });
      return;
    }
    worker.current?.send({
      type: "generate", id, mode, question, history: history.slice(-8),
      preference: preferences ? Object.values(preferences).join(", ") : undefined,
    });
  }

  function prepareDraft(prompt: string) {
    patch(active, (entry) => ({
      ...entry,
      draft: [entry.draft, prompt].filter(Boolean).join("\n\n").slice(0, MAX_QUESTION),
    }));
    composer.current?.focus();
  }

  function closeDrawer() {
    if (drawer.current?.open) drawer.current.close();
  }

  function chooseChat(id: number) {
    setActive(id);
    setNotice("");
    closeDrawer();
    composer.current?.focus();
  }

  function sidebar(mobile: boolean) {
    return <>
      <div className={styles.sidebarHeader}>
        <PadhAILogo />
        <button type="button" className={styles.iconButton} aria-label={mobile ? "Close sidebar" : "Collapse sidebar"}
          onClick={() => mobile ? closeDrawer() : setSidebarOpen(false)}>
          <Icon name={mobile ? "close" : "panel"} />
        </button>
      </div>
      <button type="button" className={styles.newChat} onClick={() => { closeDrawer(); newChat(); }}>
        <Icon name="plus" /> New Conversation
      </button>
      <nav className={styles.history} aria-label="Conversations">
        <div className={styles.historyHeader}>
          <h2>Chat history</h2>
          <p>Available in this tab</p>
        </div>
        {chats.some((entry) => entry.turns.length > 0)
          ? <ul>{chats.filter((entry) => entry.turns.length || entry.draft).map((entry) => <li key={entry.id}>
              <button type="button" aria-current={entry.id === active ? "true" : undefined} onClick={() => chooseChat(entry.id)}>
                <Icon name="chat" /><span>{entry.title}</span>
              </button>
            </li>)}</ul>
          : <p className={styles.emptyHistory}>Your conversations will appear here.</p>}
      </nav>
      <div className={styles.sidebarFooter}>
        <button type="button" className={styles.settingsButton} aria-haspopup="dialog"
          onClick={(event) => {
            settingsReturnFocus.current = mobile ? drawerOpener.current : event.currentTarget;
            closeDrawer();
            setSettingsOpen(true);
          }}>
          <Icon name="settings" /><span>Settings</span>
        </button>
        <ThemeToggle />
      </div>
    </>;
  }

  const ready = phase === "ready";
  const hasMessages = chat.turns.length > 0;
  const showSetup = !hostedBeta && !ready && (setupOpen || phase === "loading" || phase === "unsupported" || !!notice);
  const status = notice || (hostedBeta ? hostedBeta === "locked" ? publicBetaSiteKey ? "Confirm eligibility to join the beta." : "An invite is required." : busy ? "PadhAI is thinking…" : "Hosted tutor ready." : {
    checking: "Checking browser support…",
    unsupported: "This browser could not provide WebGPU with 16-bit shader support. You can keep editing your draft.",
    idle: "AI tutoring is under development. On-device replies require a one-time model download.",
    loading: progress === undefined ? "Loading the on-device model…" : progress === 100
      ? "Download complete. Initializing the model…" : `Downloading model weights: ${progress}%`,
    ready: busy ? "PadhAI is thinking on this device…" : "On-device tutor ready.",
  }[phase]);

  return <div className={styles.shell} data-sidebar={sidebarOpen}>
    <aside
      className={styles.desktopSidebar}
      aria-label="PadhAI sidebar"
      aria-hidden={!sidebarOpen}
      inert={!sidebarOpen}
    >
      {sidebar(false)}
    </aside>
    <dialog ref={drawer} aria-label="PadhAI sidebar" className={styles.drawer}
      onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}>
      <div className={styles.drawerContent}>{sidebar(true)}</div>
    </dialog>
    <main id="main-content" tabIndex={-1} className={styles.workspace}>
      <AmbientBackground calm={hasMessages} />
      <header className={styles.header}>
        <div>
          <button type="button" aria-label="Open sidebar" ref={drawerOpener} className={`${styles.iconButton} ${styles.mobileMenu}`}
            onClick={() => drawer.current?.showModal?.()}><Icon name="panel" /></button>
          {!sidebarOpen && <button type="button" aria-label="Expand sidebar" className={`${styles.iconButton} ${styles.desktopMenu}`}
            onClick={() => setSidebarOpen(true)}><Icon name="panel" /></button>}
          <span className={styles.workspaceBadge}>
            <span className={styles.statusDot} data-phase={phase} aria-hidden="true" />
            <span className={styles.workspaceName}>Tutor workspace</span>
          </span>
        </div>
        {phase === "idle" && !notice
          ? <button type="button" className={styles.experimental} onClick={() => setSetupOpen((open) => !open)}
              aria-expanded={showSetup} aria-controls={showSetup ? "local-tutor-setup" : undefined}>
              <Icon name="chip" /> Experimental AI
            </button>
          : <span className={styles.experimental}><Icon name="chip" /> {hostedBeta ? "Hosted AI beta" : "Experimental AI"}</span>}
      </header>

      <div className={styles.viewport} ref={viewport}>
        {!hasMessages ? <section className={styles.welcome} aria-labelledby="tutor-welcome">
          <div className={styles.welcomeStage}>
            <PadhAIIntelligenceOrb />
          </div>
          <div className={`${styles.taglinePill} ${styles.welcomeDelay1}`}>
            <span className={styles.taglineDot} aria-hidden="true" />
            <span>{APP_TAGLINE}</span>
          </div>
          <h1 id="tutor-welcome" className={styles.welcomeDelay1}>What do you want to learn today?</h1>
          <p className={styles.welcomeDelay2}>Big questions, small doubts. Let&apos;s figure it out together.</p>
          <div className={styles.starters}>
            {starters.map((starter) => <button key={starter.icon} type="button" className={`${styles.starter} ${styles.starterItem}`} data-kind={starter.icon}
              onClick={() => prepareDraft(starter.prompt)}>
              <span className={styles.starterIcon}><Icon name={starter.icon} /></span>
              <span className={styles.starterCopy}><strong>{starter.title}</strong><small>{starter.description}</small></span>
              <span className={styles.starterArrow}><Icon name="arrow" /></span>
            </button>)}
          </div>
        </section> : <section aria-label="Conversation" role="log" className={styles.messages}>
          {chat.turns.map((turn, index) => <article key={index} data-role={turn.role} data-solution={turn.solution ? "true" : undefined} className={styles.message}>
            {turn.role === "assistant" && <PadhAILogoIcon className={styles.messageLogo} />}
            <div className={styles.messageBody}>
              <h2>{turn.role === "user" ? "You" : turn.solution ? "PadhAI · Get Solution response" : "PadhAI"}</h2>
              {turn.role === "user" ? <p dir="auto" className={styles.learnerText}>{turn.content}</p>
                : <div dir="auto" className={styles.markdown}><ConversationMarkdown content={turn.content} /></div>}
            </div>
          </article>)}
          {busy && <div className={styles.thinkingRow} aria-hidden="true">
            <PadhAILogoIcon className={styles.messageLogo} />
            <div className={styles.thinkingDots}><span /><span /><span /></div>
            <span className={styles.thinkingLabel}>Synthesizing guidance…</span>
          </div>}
        </section>}
      </div>

      <div className={styles.composerDock}>
        <div className={styles.composerInner}>
          {privacyEmail && <details className={styles.privacyNotice}>
            <summary>Privacy and AI processing</summary>
            <p>Cloudflare Workers AI processes your message and recent conversation context to reply. Saved learning memory stays in this browser. Keep personal details out of chat.</p>
            <p>Cloudflare Turnstile checks for abuse. PadhAI uses your connection’s country for eligibility and a daily pseudonymous network identifier for rate limits. Your beta session expires within eight hours.</p>
            <p>See <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/">Cloudflare’s data handling and retention policy</a>. For privacy questions or requests, email <a href={`mailto:${privacyEmail}`}>{privacyEmail}</a>.</p>
          </details>}
          {hostedBeta === "locked" && <form className={styles.setup} aria-label={publicBetaSiteKey ? "Join hosted tutor beta" : "Hosted tutor invite"}
            onSubmit={(event) => { event.preventDefault(); void redeemInvite(event.currentTarget); }}>
            <div>
              <h2>Hosted tutor beta</h2>
              {publicBetaSiteKey ? <>
                <p>For adults connecting from India. Keep personal details out of chat. Cloudflare processes your messages and verifies access to prevent abuse.</p>
              </> : <label>Invite code <input name="invite" type="password" autoComplete="off" required maxLength={128} /></label>}
              <p><label><input name="consent" type="checkbox" required onChange={(event) => { if (event.currentTarget.checked) setConsented(true); }} /> I am 18 or older and agree that this chat is sent to Cloudflare Workers AI.</label></p>
              {publicBetaSiteKey && consented && <>
                <div className="cf-turnstile" data-sitekey={publicBetaSiteKey} data-action="join_beta" data-size="flexible" />
                <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />
              </>}
              <button className={styles.setupAction} disabled={redeeming}>Join beta</button>
            </div>
          </form>}
          {showSetup && <section id="local-tutor-setup" className={styles.setup} aria-label="On-device tutor setup">
            <span className={styles.setupIcon}><Icon name="chip" /></span>
            <div>
              <h2>{phase === "unsupported" ? "On-device tutor unavailable" : "Set up experimental AI"}</h2>
              <p>{phase === "unsupported" ? "A compatible GPU and browser are required."
                : "Allow about 1.44 GB for the first download. Replies are generated on this device and can be inaccurate."}</p>
              {phase === "loading" && progress !== undefined && (
                <div className={styles.progressTrack} aria-hidden="true">
                  <div className={styles.progressFill} style={{ width: `${Math.max(4, Math.min(100, progress))}%` }} />
                </div>
              )}
              {phase === "idle" && <button type="button" className={styles.setupAction} onClick={load}>Load on-device tutor</button>}
              {phase === "loading" && <button type="button" className={styles.setupAction}
                onClick={() => resetWorker("Download stopped. Downloaded files may be cached.")}>Cancel download</button>}
            </div>
          </section>}
          <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); generate("discussion"); }}>
            <label htmlFor="tutor-question" className="sr-only">Ask PadhAI</label>
            <textarea id="tutor-question" ref={composer} rows={1} maxLength={MAX_QUESTION}
              placeholder="Ask me anything you want to learn..." value={chat.draft}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && ready && !busy && chat.draft.trim()) {
                  event.preventDefault();
                  generate("discussion");
                }
              }}
              onChange={(event) => {
                const draft = event.target.value;
                patch(active, (entry) => ({ ...entry, draft }));
              }} />
            <div className={styles.composerTools}>
              <span className={styles.mode}><Icon name="chat" /> Discussion mode</span>
              <div>
                {ready && lastQuestion && <button type="button" className={styles.solution} disabled={busy} onClick={() => generate("solution")}>Get Solution</button>}
                {busy ? <button type="button" className={styles.solution}
                  onClick={() => resetWorker(hostedBeta ? "Stopped waiting for the reply." : "Stopped. Load the tutor to continue; downloaded files may be cached.")}>Stop</button>
                  : <button type="submit" className={styles.send} aria-label="Send" disabled={!ready || !chat.draft.trim()}><Icon name="send" /></button>}
              </div>
            </div>
          </form>
          <div className={styles.composerNotes}>
            <p role="status">{status}</p>
            {phase === "idle" && !showSetup && <button type="button" className={styles.setupAction} onClick={() => setSetupOpen(true)}>Tutor setup <Icon name="arrow" /></button>}
          </div>
          <p className={styles.privacyNotice}>{hostedBeta ? "Your messages and recent chat context are sent to Cloudflare Workers AI. Saved learning memory stays in this browser." : "Personalized learning saves topic labels and preferences in this browser by default. Manage or clear them in Settings."}</p>
        </div>
      </div>
    </main>
    {settingsOpen && <LearningDashboard localTutor onClose={() => {
      setSettingsOpen(false);
      window.requestAnimationFrame(() => settingsReturnFocus.current?.focus());
    }} resumeBlocked={busy}
      onResume={hostedBeta ? undefined : (key, generation, label, preferences) => {
        const current = browserMemory.read().memory;
        if (!current?.enabled || current.generation !== generation || !current.topics.some((topic) => topicKey(topic.label) === key)) return;
        prepareDraft(resumeMessage(label, preferences));
        setSettingsOpen(false);
        window.requestAnimationFrame(() => composer.current?.focus());
      }} />}
  </div>;
}

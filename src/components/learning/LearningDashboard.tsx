"use client";

import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { preferences, topicKey } from "@/lib/learning-memory/contract";
import { finishReview, revisionTopics, type Memory } from "@/lib/learning-memory/model";
import { browserMemory, subscribeMemory } from "@/lib/learning-memory/storage";

const button =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-alt)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-[background-color,border-color,transform,box-shadow] duration-150 hover:border-[var(--border-accent)] hover:bg-[var(--accent-lavender-soft)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)] disabled:cursor-default disabled:opacity-45";
const dangerButton =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-sm font-semibold text-rose-700 dark:text-rose-200 transition-[background-color,border-color,transform] duration-150 hover:border-rose-400/60 hover:bg-rose-500/20 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)] disabled:cursor-default disabled:opacity-45";
const label = "flex min-w-0 flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]";
const select =
  "max-w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]";
const outcome = { correct: "Correct", partial: "Partly correct", needs_practice: "Needs practice" };
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

interface Props {
  publicMode?: boolean;
  localTutor?: boolean;
  canResume?: (key: string) => boolean;
  onClose: () => void;
  onResume?: (key: string, generation: string, label: string, preferences: Memory["preferences"]) => void;
  resumeBlocked: boolean;
}

export function LearningDashboard({ onClose, onResume, resumeBlocked, publicMode = false, canResume, localTutor = false }: Props) {
  const [snapshot, setSnapshot] = useState(() => browserMemory.read());
  const [privacyView, setPrivacyView] = useState(false);
  const [status, setStatus] = useState("");
  const [confirm, setConfirm] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const { memory, issue, unavailable } = snapshot;
  const topics = memory?.topics ?? [];
  const [now, setNow] = useState(Date.now);
  const due = revisionTopics(topics, now);
  const dialogTitle = localTutor ? (privacyView ? "Privacy and saved data" : "Settings") : "Learning memory";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const unsubscribe = subscribeMemory(() => {
      setSnapshot(browserMemory.read());
      setNow(Date.now());
    });
    const clock = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      unsubscribe();
      window.clearInterval(clock);
      if (element?.open) element.close();
    };
  }, []);

  useEffect(() => {
    if (localTutor) dialog.current?.querySelector<HTMLHeadingElement>("h2")?.focus();
  }, [privacyView, localTutor]);

  async function change(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      setConfirm(undefined);
      setStatus(success);
    } catch {
      setStatus("The change could not be saved. Browser storage may be blocked or full.");
    }
  }

  function editTopic(key: string, transform: (topic: Memory["topics"][number]) => Memory["topics"][number], invalidate = false) {
    return browserMemory.update((current) => {
      if (!current?.enabled || current.generation !== memory?.generation ||
          !current.topics.some(({ label }) => topicKey(label) === key)) throw new Error("The saved topic changed.");
      return {
        ...current, generation: invalidate ? crypto.randomUUID() : current.generation,
        topics: current.topics.map((topic) => topicKey(topic.label) === key ? transform(topic) : topic),
      };
    });
  }

  function exportMemory() {
    const current = browserMemory.read().memory;
    if (!current) return;
    const { version, enabled, topics, preferences } = current;
    const exported = { version, enabled, topics, preferences };
    const url = URL.createObjectURL(new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "padhai-learning-memory.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setStatus("Learning memory export requested.");
  }

  function updatePreference(key: keyof Memory["preferences"], value: string) {
    return browserMemory.update((current) => {
      if (!current?.enabled || current.generation !== memory?.generation) throw new Error("Memory settings changed.");
      return { ...current, preferences: preferences.parse({ ...current.preferences, [key]: value || undefined }) };
    });
  }

  const savedLearning = <>
    {memory?.enabled && !publicMode && !localTutor && <details className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-3.5">
      <summary className="cursor-pointer font-bold">Teaching preferences for resumed topics</summary>
      <label className={label}>Explanation depth
        <select className={select} value={memory.preferences.depth ?? ""} onChange={(event) => void change(() => updatePreference("depth", event.target.value), "Preference saved.")}>
          <option value="">Let the tutor adapt</option><option value="simple">Simple</option><option value="advanced">Advanced</option>
        </select>
      </label>
      <label className={label}>Explanation style
        <select className={select} value={memory.preferences.style ?? ""} onChange={(event) => void change(() => updatePreference("style", event.target.value), "Preference saved.")}>
          <option value="">Let the tutor adapt</option><option value="analogy">Analogies</option><option value="example">Examples</option><option value="socratic">Guiding questions</option><option value="concept">Direct explanations</option>
        </select>
      </label>
      <label className={label}>Tutor language
        <select className={select} value={memory.preferences.language ?? ""} onChange={(event) => void change(() => updatePreference("language", event.target.value), "Preference saved.")}>
          <option value="">Match my message</option><option>English</option><option>Hindi</option><option>Hinglish</option>
        </select>
      </label>
      {memory.preferences.language === "Hindi" && <label className={label}>Hindi writing script
        <select className={select} value={memory.preferences.hindiScript ?? ""} onChange={(event) => void change(() => updatePreference("hindiScript", event.target.value), "Preference saved.")}>
          <option value="">Devanagari by default</option><option value="Devanagari">Devanagari</option><option value="Latin">Romanized Hindi</option>
        </select>
      </label>}
    </details>}

    <section aria-labelledby="saved-topics" className="space-y-2.5">
      <h3 id="saved-topics" className="text-sm font-bold tracking-tight">Continue learning</h3>
      {topics.length === 0 && <p className="text-sm text-[var(--text-secondary)]">No saved topics yet. When memory is on, {publicMode ? "complete a practice question" : "discuss a concept or complete a practice question"} to begin.</p>}
      {topics.length > 0 && <>
        <p className="text-sm text-[var(--text-secondary)]">{due.length ? `${due.length} due for revision. Start with ${due[0].label}.` : "No reviews are due."}</p>
        {resumeBlocked && <p className="text-sm text-[var(--text-secondary)]">Finish the current request and send or clear any text or attached code before resuming.</p>}
      </>}
      {[...due, ...topics.filter((topic) => !due.includes(topic))].map((topic) => {
        const key = topicKey(topic.label);
        return <details key={key} className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-3.5">
          <summary className="cursor-pointer break-words font-semibold" dir="auto">{topic.label} <span className="text-sm font-normal text-[var(--accent-lavender-strong)]">{due.includes(topic) ? "· Review due" : ""}</span></summary>
          <p className="text-xs text-[var(--text-secondary)]">Last activity {date.format(topic.activeAt)}{topic.reviewedAt !== undefined && ` · ${topic.reviewSource === "practice" ? "Practiced" : "Marked reviewed"} ${date.format(topic.reviewedAt)}`}{topic.dueAt !== undefined && ` · Next review ${date.format(topic.dueAt)}`}</p>
          <div className="space-y-1.5 break-words text-sm text-[var(--text-secondary)]" dir="auto">
            {topic.objective && <p>Suggested objective · {topic.objective}</p>}
            {topic.demonstrated && <p>Tutor observation · {topic.demonstrated}</p>}
            {topic.revisit && <p>Suggested revision · {topic.revisit}</p>}
            {topic.misconceptions.map((item) => <p key={item.concept}>
              {item.status === "open" ? "Possible unresolved misconception" : item.status === "withdrawn" ? "Withdrawn observation" : "Possible correction"} · {item.summary}
              {memory?.enabled && <button type="button" className={`${button} ml-2`} onClick={() => void change(() => editTopic(key,
                (current) => ({ ...current, misconceptions: current.misconceptions.filter((entry) => entry.concept !== item.concept) }), true), "Observation removed.")}>Remove observation</button>}
            </p>)}
            {topic.outcomes.map((item, index) => <p key={index}>{date.format(item.at)} · {item.concept} · {outcome[item.outcome]} ({item.method === "objective" ? "answer key" : "AI feedback"})</p>)}
          </div>
          <div className="flex flex-wrap gap-2">
            {onResume && <button type="button" className={button} disabled={!memory?.enabled || resumeBlocked || (publicMode && !canResume?.(key))}
              onClick={() => onResume(key, memory!.generation, topic.label, memory!.preferences)}>{publicMode && !localTutor ? "Open saved lesson" : "Prepare resume message"}</button>}
            <button type="button" className={button} disabled={!memory?.enabled} onClick={() => void change(() =>
              editTopic(key, (current) => finishReview(current, Date.now())), "Review recorded. This does not change practice evidence.")}>Mark reviewed</button>
            {memory?.enabled && (topic.objective || topic.demonstrated || topic.revisit || topic.misconceptions.length > 0) &&
              <button type="button" className={button} onClick={() => void change(() => editTopic(key, (current) => ({
                ...current, objective: undefined, demonstrated: undefined, revisit: undefined, misconceptions: [],
              }), true), "Tutor observations removed.")}>Remove tutor observations</button>}
            {confirm === key && memory ? <button type="button" className={dangerButton}
              onClick={() => void change(() => browserMemory.deleteTopic(memory.generation, key), "Saved topic deleted.")}>Confirm topic deletion</button>
              : <button type="button" className={button} onClick={() => setConfirm(key)}>Delete topic</button>}
          </div>
        </details>;
      })}
    </section>
  </>;

  const personalizedOn = Boolean(memory?.enabled);

  return <dialog ref={dialog} aria-labelledby="memory-heading"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    className="animate-dialog-enter fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-[var(--shadow-elevated)] backdrop:bg-black/65 backdrop:backdrop-blur-sm sm:p-6">
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
        <h2 id="memory-heading" tabIndex={-1} className="text-xl font-extrabold tracking-tight focus:outline-none sm:text-2xl">{dialogTitle}</h2>
        <button autoFocus type="button" className={button} onClick={onClose}>Close <span className="sr-only">{dialogTitle.toLowerCase()}</span></button>
      </header>
      {localTutor && privacyView ? <section className="space-y-4">
        <button type="button" className={button} onClick={() => setPrivacyView(false)}>Back to Settings</button>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">The on-device tutor can use these records in this browser. Pausing keeps them. Clearing deletes them and turns personalization off. Anyone using this browser profile may be able to read the records.</p>
        {memory && <button type="button" className={button} onClick={exportMemory}>Download saved data</button>}
        {status && <p role="status" className="text-sm font-medium text-[var(--accent-lavender-strong)]">{status}</p>}
        {savedLearning}
      </section> : <>
      {localTutor && <section aria-labelledby="appearance-heading" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4">
        <div>
          <h3 id="appearance-heading" className="text-sm font-bold tracking-tight">Appearance</h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Switch between PadhAI dark flagship and warm light themes.</p>
        </div>
        <ThemeToggle />
      </section>}
      <section aria-label={localTutor ? "Privacy & Personalization" : undefined} className="space-y-4">
        {localTutor ? <>
          <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold tracking-tight">Personalization &amp; browser storage</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Save topic labels and preferences locally in this browser.</p>
              </div>
              <button type="button" role="switch" aria-checked={personalizedOn} className={button}
                disabled={Boolean(unavailable || issue)} onClick={() => void change(
                  () => browserMemory.consent(!memory?.enabled), memory?.enabled ? "Personalized learning paused." : "Personalized learning enabled."
                )}>
                <span aria-hidden="true" className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${personalizedOn ? "bg-[var(--accent-electric)]" : "bg-[var(--border-strong)]"}`}>
                  <span className={`h-3 w-3 rounded-full bg-white transition-transform ${personalizedOn ? "translate-x-3" : "translate-x-0"}`} />
                </span>
                Personalized learning <span aria-hidden="true" className="text-[var(--text-secondary)]">· {personalizedOn ? "On" : "Off"}</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
              <button type="button" className={button} disabled={!memory && !issue} onClick={() => setConfirm("clear")}>Clear saved learning data</button>
              <button type="button" className="min-h-10 cursor-pointer rounded-lg px-2 text-sm font-semibold text-[var(--accent-lavender-strong)] underline-offset-4 hover:underline"
                onClick={() => { setConfirm(undefined); setPrivacyView(true); }}>Privacy and saved data</button>
            </div>
          </div>
        </> : <>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">Save short topic summaries, practice outcomes, revision dates and teaching preferences in this browser profile. {publicMode ? "The public lab keeps this information on your device." : "On an explicit resume, sending the prepared message shares a small summary and your preferences with Gemini."} Anyone using this browser profile may be able to read the records. Private browsing, clearing site data, switching devices and browser storage failures can leave this history unavailable.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={Boolean(unavailable || issue)} onClick={() => void change(
              () => browserMemory.consent(!memory?.enabled), memory?.enabled ? "Memory paused. Saved records are still on this device." : "Learning memory enabled."
            )}>{memory?.enabled ? "Disable learning memory" : "Enable learning memory"}</button>
            {memory && <button type="button" className={button} onClick={exportMemory}>Export JSON</button>}
            {(memory || issue) && <button type="button" className={button} onClick={() => setConfirm("clear")}>Clear all learning memory</button>}
          </div>
        </>}

        <p role="status" className="break-words text-sm text-[var(--text-secondary)] empty:hidden">
          {status || (unavailable ? "Browser storage is unavailable. You can continue using the tutor."
            : issue === "version" ? "This record was written by an unsupported version. Clear it only if you want to discard it."
            : issue ? "Saved memory is unreadable. Clear it to start again."
            : localTutor ? "" : memory?.enabled ? "Memory is on." : "Memory is off. Disabling keeps saved data. Clearing removes it and turns memory off.")}
        </p>
        {confirm === "clear" && <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5">
          <p className="text-sm font-medium">Permanently delete saved topics, outcomes and preferences from this browser?</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={dangerButton} onClick={() => void change(localTutor ? browserMemory.clearAndPause : browserMemory.clear, "Learning memory cleared and turned off.")}>Delete all saved data</button>
            <button type="button" className={button} onClick={() => setConfirm(undefined)}>Keep data</button>
          </div>
        </div>}

        {!localTutor && savedLearning}
      </section>
      </>}

    </div>
  </dialog>;
}

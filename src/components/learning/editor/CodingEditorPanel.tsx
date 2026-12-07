"use client";

import { useCallback, useState, type FormEvent } from "react";
import { MAX_CODE_CHARS, MAX_MESSAGE_CHARS } from "@/lib/backend/coding-tutor-contract";
import { CODE_LANGUAGES, CODE_LANGUAGE_IDS, type CodeLanguage } from "@/lib/shared/code-languages";
import { CodeMirrorSurface } from "./CodeMirrorSurface";

export interface EditorDiscussion {
  message: string;
  code: string;
  language: CodeLanguage;
  walkthrough?: true;
}

export interface TutorCodeInsertion {
  source: string;
  kind: "snippet" | "solution";
}

interface Draft {
  source: string;
  scope: number;
}

interface Props {
  scope: number;
  busy: boolean;
  expanded: boolean;
  insertion: TutorCodeInsertion | null;
  onToggleExpanded: () => void;
  onCollapse: () => void;
  onDismissInsertion: () => void;
  onDiscuss?: (input: EditorDiscussion) => Promise<boolean>;
}

export function CodingEditorPanel({
  scope, busy, expanded, insertion, onToggleExpanded, onCollapse, onDismissInsertion, onDiscuss,
}: Props) {
  const [language, setLanguage] = useState<CodeLanguage>("python");
  const [drafts, setDrafts] = useState<Partial<Record<CodeLanguage, Draft>>>({});
  const [question, setQuestion] = useState({ text: "", scope });
  const [status, setStatus] = useState("");
  const [insertionTarget, setInsertionTarget] = useState<{
    candidate: TutorCodeInsertion;
    language: CodeLanguage;
  }>();
  const draft = drafts[language];
  const source = draft?.source ?? "";
  const previousScope = Boolean(source.trim()) && draft?.scope !== scope;
  const activeQuestion = question.scope === scope ? question.text : "";
  const { label, filename, starter } = CODE_LANGUAGES[language];
  const confirmedTarget = insertionTarget?.candidate === insertion && insertionTarget?.language === language;

  const updateSource = useCallback((id: CodeLanguage, next: string) => {
    setDrafts((current) => {
      const previous = current[id];
      if (previous?.source === next) return current;
      // Editing a retained draft does not opt it in to a new topic.
      return { ...current, [id]: { source: next, scope: previous?.scope ?? scope } };
    });
  }, [scope]);

  const announceLimit = useCallback(() => {
    setStatus(`Draft limit reached. The edit would exceed ${MAX_CODE_CHARS.toLocaleString()} characters.`);
  }, []);

  function appendTutorCode() {
    if (!insertion || !confirmedTarget || previousScope) return;
    const separator = source ? (source.endsWith("\n") ? "\n" : "\n\n") : "";
    const next = source + separator + insertion.source;
    if (next.length > MAX_CODE_CHARS) {
      announceLimit();
      return;
    }
    updateSource(language, next);
    setStatus(`Added the tutor’s ${insertion.kind} to ${filename}.`);
    setInsertionTarget(undefined);
    onDismissInsertion();
  }

  async function shareDraft(walkthrough = false) {
    if (busy || previousScope || !source.trim() || source.length > MAX_CODE_CHARS) return;
    const submitted = activeQuestion;
    const accepted = await onDiscuss?.({
      message: walkthrough
        ? ["Show an educational dry run of my code as a guided hint.", submitted.trim()].filter(Boolean).join(" ").slice(0, MAX_MESSAGE_CHARS)
        : submitted.trim() || "Can you review my approach and give me a hint?",
      ...(walkthrough ? { walkthrough: true } : {}),
      code: source,
      language,
    });
    if (accepted && !walkthrough) {
      setQuestion((current) => current.scope === scope && current.text === submitted ? { text: "", scope } : current);
    }
  }

  return <section aria-labelledby="code-editor-heading" className={`editorial-card min-w-0 overflow-hidden rounded-3xl shadow-sm ${expanded ? "editor-expanded" : ""}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-4 sm:px-5">
      <div className="min-w-0">
        <h2 id="code-editor-heading" className="font-bold">Code editor</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">Drafts stay in this tab until you reload.</p>
      </div>
      <div className="flex flex-wrap gap-1">
        <button type="button" className="editor-tool" aria-pressed={expanded} onClick={onToggleExpanded}>
          {expanded ? "Restore split" : "Expand editor"}
        </button>
        <button type="button" className="editor-tool" onClick={onCollapse}>Collapse editor</button>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5 sm:px-5">
      <div className="flex items-center gap-2">
        <label htmlFor="editor-language" className="text-xs font-semibold">Language</label>
        <select id="editor-language" className="editor-tool py-2" value={language}
          onChange={(event) => { setLanguage(event.target.value as CodeLanguage); setStatus(""); }}>
          {CODE_LANGUAGE_IDS.map((id) => <option key={id} value={id}>{CODE_LANGUAGES[id].label}</option>)}
        </select>
      </div>
      <span className="rounded-lg bg-[var(--accent-lavender-soft)] px-2 py-1 font-mono text-xs text-[var(--accent-lavender-strong)]">{filename}</span>
      <button type="button" className="editor-tool" disabled={source.length > 0}
        onClick={() => updateSource(language, starter)}>Add starter</button>
    </div>

    {previousScope && <div className="space-y-2 border-b border-[var(--border-hairline)] bg-[var(--accent-yellow)] px-4 py-3 text-sm sm:px-5">
      <p>This draft belongs to a previous topic or conversation. Review it before sharing it here.</p>
      <button type="button" className="editor-tool" onClick={() => {
        setDrafts((current) => ({ ...current, [language]: { source, scope } }));
        setStatus(`${filename} is ready to share in this conversation.`);
      }}>Use this draft here</button>
    </div>}

    {insertion && <div className="space-y-2 border-b border-[var(--border-hairline)] bg-[var(--accent-lavender-soft)] px-4 py-3 sm:px-5">
      <h3 className="text-sm font-semibold">Add the tutor’s {insertion.kind}</h3>
      <label htmlFor="insertion-language" className="block text-xs font-semibold">Matching language for this code</label>
      <select id="insertion-language" className="editor-tool py-2" value={confirmedTarget ? language : ""}
        onChange={(event) => {
          const target = event.target.value as CodeLanguage;
          setInsertionTarget({ candidate: insertion, language: target });
          setLanguage(target);
        }}>
        <option value="" disabled>Choose a language</option>
        {CODE_LANGUAGE_IDS.map((id) => <option key={id} value={id}>{CODE_LANGUAGES[id].label}</option>)}
      </select>
      <p className="text-xs leading-relaxed">The code is appended to the draft so your existing work stays intact.</p>
      <pre tabIndex={0} aria-label="Code to append" className="max-h-28 overflow-auto rounded-lg bg-[var(--bg-surface)] p-2 text-xs"><code>{insertion.source}</code></pre>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="editor-tool" disabled={!confirmedTarget || previousScope} onClick={appendTutorCode}>Append to {filename}</button>
        <button type="button" className="editor-tool" onClick={() => { setInsertionTarget(undefined); onDismissInsertion(); }}>Cancel insertion</button>
      </div>
    </div>}

    <CodeMirrorSurface language={language} source={source} onChange={updateSource} onLimit={announceLimit} />
    <div className="flex flex-wrap justify-between gap-x-3 border-t border-[var(--border-hairline)] px-4 py-2 text-xs text-[var(--text-secondary)] sm:px-5">
      <span id="editor-keyboard-help">Tab indents. Press Esc, then Tab to leave the editor.</span>
      <span>{source.length.toLocaleString()} / {MAX_CODE_CHARS.toLocaleString()} characters</span>
    </div>
    {status && <p role="status" className="px-4 pb-2 text-sm text-[var(--accent-lavender-strong)] sm:px-5">{status}</p>}

    {onDiscuss ? <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void shareDraft(); }} className="space-y-2 border-t border-[var(--border-hairline)] p-4 sm:p-5">
      <label htmlFor="editor-question" className="block text-sm font-semibold">What would you like to discuss about this code?</label>
      <textarea id="editor-question" rows={2} maxLength={MAX_MESSAGE_CHARS}
        value={activeQuestion} onChange={(event) => setQuestion({ text: event.target.value, scope })}
        placeholder="Can you spot the logic mistake?"
        className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 py-2 text-sm placeholder:text-[var(--text-muted)]" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="editor-share-help" className="text-xs leading-relaxed text-[var(--text-secondary)]">Shares the current {label} draft and question with PadhAI.</p>
        <button type="submit" aria-describedby="editor-share-help"
          disabled={busy || previousScope || !source.trim()}
          className="min-h-11 rounded-full bg-[var(--cta-bg)] px-4 py-2 text-sm font-semibold text-[var(--cta-text)] hover:bg-[var(--cta-hover)] disabled:opacity-45">
          Discuss My Code
        </button>
        <button type="button" aria-describedby="editor-share-help" className="editor-tool"
          disabled={busy || previousScope || !source.trim()} onClick={() => void shareDraft(true)}>
          Request Educational Dry Run
        </button>
      </div>
    </form> : <p className="border-t border-[var(--border-hairline)] p-4 text-sm">Draft code in your browser. Code sharing and execution are unavailable in the public lab.</p>}
  </section>;
}

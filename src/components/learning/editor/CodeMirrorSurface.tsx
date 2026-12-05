"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, indentOnInput, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { openSearchPanel, searchKeymap } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import { MAX_CODE_CHARS } from "@/lib/backend/coding-tutor-contract";
import type { CodeLanguage } from "@/lib/shared/code-languages";

const loadMode: Record<CodeLanguage, () => Promise<Extension>> = {
  c: () => import("@codemirror/legacy-modes/mode/clike").then(({ c }) => StreamLanguage.define(c)),
  cpp: () => import("@codemirror/lang-cpp").then(({ cpp }) => cpp()),
  java: () => import("@codemirror/lang-java").then(({ java }) => java()),
  python: () => import("@codemirror/lang-python").then(({ python }) => python()),
  javascript: () => import("@codemirror/lang-javascript").then(({ javascript }) => javascript()),
};

const grammar = new Compartment();
const plainText: Extension = [];
const theme = EditorView.theme({
  "&": { backgroundColor: "var(--bg-page)", color: "var(--text-primary)", minWidth: "0" },
  ".cm-scroller": { minHeight: "16rem", maxHeight: "48svh", overflow: "auto", fontFamily: "var(--editor-mono)", fontSize: "0.875rem" },
  ".cm-content": { paddingBlock: "0.75rem" },
  ".cm-line": { paddingInline: "0.625rem" },
  ".cm-gutters": { color: "var(--text-muted)", backgroundColor: "var(--bg-surface-alt)", borderColor: "var(--border-hairline)" },
  ".cm-activeLine": { backgroundColor: "var(--accent-lavender-soft)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "var(--accent-lavender-soft)" },
  ".cm-cursor": { borderLeftColor: "var(--text-primary)" },
  "&.cm-focused": { outline: "2px solid var(--accent-lavender-strong)", outlineOffset: "-2px" },
  ".cm-panels": { backgroundColor: "var(--bg-surface-alt)", color: "var(--text-primary)" },
  ".cm-panel.cm-search": { display: "flex", flexWrap: "wrap", gap: "0.25rem", alignItems: "center" },
  ".cm-panel.cm-search input, .cm-panel.cm-search button": { maxWidth: "100%", minHeight: "1.75rem" },
  ".cm-textfield, .cm-button": { background: "var(--bg-surface)", color: "var(--text-primary)", borderColor: "var(--border-strong)" },
  "&.cm-editor .cm-matchingBracket": { backgroundColor: "var(--accent-lavender-soft)", outline: "1px solid var(--accent-lavender)" },
});

const highlighting = syntaxHighlighting(HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.controlKeyword], color: "var(--accent-lavender-strong)", fontWeight: "600" },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: "var(--editor-string)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--editor-number)" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "var(--text-muted)", fontStyle: "italic" },
  { tag: [tags.typeName, tags.className, tags.function(tags.variableName)], color: "var(--editor-type)" },
]));

interface Props {
  language: CodeLanguage;
  source: string;
  onChange: (language: CodeLanguage, source: string) => void;
  onLimit: () => void;
}

export function CodeMirrorSurface({ language, source, onChange, onLimit }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const states = useRef(new Map<CodeLanguage, EditorState>());
  const modes = useRef(new Map<CodeLanguage, Promise<Extension>>());
  const displayed = useRef<CodeLanguage | undefined>(undefined);
  const callbacks = useRef({ onChange, onLimit });
  const [failedMode, setFailedMode] = useState<CodeLanguage>();

  useLayoutEffect(() => {
    callbacks.current = { onChange, onLimit };
  }, [onChange, onLimit]);

  useLayoutEffect(() => {
    if (!host.current) return;
    const view = new EditorView({ parent: host.current });
    editor.current = view;
    return () => {
      view.destroy();
      editor.current = null;
      displayed.current = undefined;
    };
  }, []);

  useLayoutEffect(() => {
    const view = editor.current;
    if (!view) return;
    if (displayed.current !== language) {
      if (displayed.current) states.current.set(displayed.current, view.state);
      const cached = states.current.get(language);
      const state = cached ?? EditorState.create({
        doc: source,
        extensions: [
          theme, highlighting, lineNumbers(), drawSelection(), highlightActiveLine(),
          history({ minDepth: 30 }), indentOnInput(), bracketMatching(), grammar.of(plainText),
          keymap.of([...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
          EditorView.contentAttributes.of({ "aria-label": "Source editor", "aria-describedby": "editor-keyboard-help", spellcheck: "false" }),
          EditorState.transactionFilter.of((transaction) => {
            if (!transaction.docChanged || transaction.newDoc.length <= MAX_CODE_CHARS) return transaction;
            // Announce after CodeMirror finishes processing the transaction.
            queueMicrotask(() => callbacks.current.onLimit());
            return [];
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) callbacks.current.onChange(language, update.state.doc.toString());
          }),
        ],
      });
      displayed.current = language;
      view.setState(state);
    }

    const current = view.state.doc.toString();
    if (source !== current) {
      const append = source.startsWith(current);
      view.dispatch({ changes: { from: append ? current.length : 0, to: current.length, insert: append ? source.slice(current.length) : source } });
    }
  }, [language, source]);

  useLayoutEffect(() => {
    if (!editor.current || grammar.get(editor.current.state) !== plainText) return;
    let cancelled = false;
    const cache = modes.current;
    let loading = cache.get(language);
    if (!loading) {
      loading = loadMode[language]().catch((error: unknown) => {
        cache.delete(language);
        throw error;
      });
      cache.set(language, loading);
    }
    void loading.then((mode) => {
      if (cancelled || displayed.current !== language) return;
      editor.current?.dispatch({ effects: grammar.reconfigure(mode) });
      setFailedMode((failed) => failed === language ? undefined : failed);
    }, () => {
      if (!cancelled) setFailedMode(language);
    });
    return () => { cancelled = true; };
  }, [language]);

  return <>
    <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] px-3 py-2">
      <button type="button" className="editor-tool" onClick={() => { if (editor.current) { undo(editor.current); editor.current.focus(); } }}>Undo</button>
      <button type="button" className="editor-tool" onClick={() => { if (editor.current) { redo(editor.current); editor.current.focus(); } }}>Redo</button>
      <button type="button" className="editor-tool" onClick={() => { if (editor.current) openSearchPanel(editor.current); }}>Find in code</button>
    </div>
    <div ref={host} className="min-w-0" />
    {failedMode === language && <p role="status" className="p-3 text-sm">Syntax highlighting could not load. Editing is still available.</p>}
  </>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { CodeLanguage } from "@/lib/shared/code-languages";
import { CODE_LANGUAGES } from "@/lib/shared/code-languages";
import { MAX_EXECUTION_INPUT, MAX_EXECUTION_SOURCE, MAX_TUTOR_DIAGNOSTIC, type ExecutionResult } from "@/lib/shared/execution-contract";
import { runCode } from "@/lib/frontend/execution-client";
import type { EditorDiscussion } from "./CodingEditorPanel";

const titles: Record<ExecutionResult["status"], string> = {
  success: "Finished",
  compilation_error: "Compilation error",
  runtime_error: "Runtime error",
  time_limit: "Program time limit exceeded",
  memory_limit: "Program memory limit exceeded",
  output_limit: "Program output limit exceeded",
};

type Snapshot = { source: string; stdin: string; language: CodeLanguage };

function outputSections(result: ExecutionResult) {
  return [
    { title: "Standard output", text: result.stdout },
    { title: "Standard error", text: result.stderr },
    { title: "Compiler diagnostics", text: result.diagnostics },
  ].filter((section): section is { title: string; text: string } => section.text !== null && section.text !== "");
}

export function ExecutionPanel({ source, language, canDiscuss, onDiscuss }: {
  source: string;
  language: CodeLanguage;
  canDiscuss: boolean;
  onDiscuss: (input: EditorDiscussion) => Promise<boolean>;
}) {
  const [stdin, setStdin] = useState("");
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState<{ snapshot: Snapshot; result: ExecutionResult }>();
  const [error, setError] = useState("");
  const [copy, setCopy] = useState("");
  const running = useRef<AbortController | null>(null);

  useEffect(() => () => {
    const controller = running.current;
    running.current = null;
    controller?.abort();
  }, []);

  const stale = completed !== undefined && (
    completed.snapshot.source !== source || completed.snapshot.language !== language || completed.snapshot.stdin !== stdin
  );

  async function run() {
    if (running.current || !source.trim() || source.length > MAX_EXECUTION_SOURCE) return;
    const snapshot = { source, language, stdin };
    const controller = new AbortController();
    running.current = controller;
    setPending(true);
    setCompleted(undefined);
    setError("");
    setCopy("");
    try {
      const reply = await runCode({ ...snapshot, run_id: crypto.randomUUID() }, controller.signal);
      if (running.current !== controller) return;
      if (reply.ok) setCompleted({ snapshot, result: reply.result });
      else {
        setCompleted(undefined);
        setError(reply.message);
      }
    } catch {
      if (running.current !== controller) return;
      setCompleted(undefined);
      setError("The connection was interrupted. A remote job may still be running.");
    } finally {
      if (running.current === controller) {
        running.current = null;
        setPending(false);
      }
    }
  }

  function stopWaiting() {
    const controller = running.current;
    running.current = null;
    controller?.abort();
    setPending(false);
    setError("Stopped waiting locally. The remote job may still be running.");
  }

  async function copyOutput() {
    if (!completed) return;
    const text = outputSections(completed.result).map((section) => `${section.title}\n${section.text}`).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopy("Output copied.");
    } catch {
      setCopy("Clipboard unavailable. You can select the output to copy it.");
    }
  }

  function discussResult() {
    if (!completed || stale || pending || !canDiscuss) return;
    const { result, snapshot } = completed;
    void onDiscuss({
      message: "Help me understand this execution result. Explain the relevant output or error and give me a hint.",
      code: snapshot.source,
      language: snapshot.language,
      executionContext: {
        status: result.status,
        stdout: result.stdout?.slice(0, MAX_TUTOR_DIAGNOSTIC) ?? null,
        stderr: result.stderr?.slice(0, MAX_TUTOR_DIAGNOSTIC) ?? null,
        diagnostics: result.diagnostics?.slice(0, MAX_TUTOR_DIAGNOSTIC) ?? null,
      },
    });
  }

  return <section aria-labelledby="execution-heading" className="space-y-3 border-t border-[var(--border-hairline)] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="execution-heading" className="font-bold">Run your code</h3>
      <button type="button" className="editor-tool" disabled={pending || !source.trim()}
        onClick={() => void run()}>Run Code</button>
    </div>
    <label htmlFor="execution-stdin" className="block text-sm font-semibold">Custom input (stdin)</label>
    <textarea id="execution-stdin" rows={3} maxLength={MAX_EXECUTION_INPUT} value={stdin}
      onChange={(event) => setStdin(event.target.value)}
      className="block w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 font-mono text-sm"
      placeholder="Enter the input your program reads, one line at a time." />
    {pending && <div className="flex flex-wrap items-center gap-2">
      <p role="status" className="text-sm">Waiting for execution…</p>
      <button type="button" className="editor-tool" onClick={stopWaiting}>Stop waiting</button>
    </div>}
    {error && <p role="alert" className="rounded-xl bg-[var(--accent-pink)] p-3 text-sm">{error}</p>}
    {completed && <div className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3">
      <div role="status">
        <p className="font-semibold">{titles[completed.result.status]} · {CODE_LANGUAGES[completed.snapshot.language].label}</p>
        {stale && <p className="text-sm">This output is from an earlier source, language, or input snapshot.</p>}
        {completed.result.truncated && <p className="text-sm">Some output was shortened.</p>}
      </div>
      <dl className="flex flex-wrap gap-x-4 text-xs text-[var(--text-secondary)]">
        {completed.result.exit_code !== null && <div><dt>Exit code</dt><dd>{completed.result.exit_code}</dd></div>}
        {completed.result.time_seconds !== null && <div><dt>Execution time</dt><dd>{completed.result.time_seconds} s</dd></div>}
        {completed.result.memory_kb !== null && <div><dt>Memory</dt><dd>{completed.result.memory_kb} KB</dd></div>}
      </dl>
      {outputSections(completed.result).map(({ title, text }) => <div key={title} className="min-w-0">
        <h4 className="mb-1 text-sm font-semibold">{title}</h4>
        <pre aria-label={title} tabIndex={0} className="max-h-60 overflow-auto rounded-lg bg-[var(--bg-surface)] p-3 text-xs"><code>{text}</code></pre>
      </div>)}
      {outputSections(completed.result).length === 0 && <p className="text-sm">The provider reported no output.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="editor-tool" disabled={!outputSections(completed.result).length}
          onClick={() => void copyOutput()}>Copy output</button>
        <button type="button" className="editor-tool" onClick={() => { setCompleted(undefined); setCopy(""); }}>Clear output</button>
        <button type="button" className="editor-tool" disabled={stale || pending || !canDiscuss}
          onClick={discussResult}>Discuss Execution Result</button>
      </div>
      {copy && <p role="status" className="text-sm">{copy}</p>}
    </div>}
  </section>;
}

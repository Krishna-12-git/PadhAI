"use client";

import dynamic from "next/dynamic";
import type { EducationalWalkthrough } from "@/lib/visualizations/walkthrough";
import type { Visualization } from "@/lib/visualizations/schema";
import { memo, useState } from "react";
import type { TutorCodeInsertion } from "./editor/CodingEditorPanel";
import type { CodingTutorSolution } from "@/lib/backend/coding-tutor-contract";

const VisualizationCard = dynamic(() => import("./visualizations/VisualizationCard").then((module) => module.VisualizationCard));

const WalkthroughCard = dynamic(() => import("./visualizations/WalkthroughCard").then((module) => module.WalkthroughCard));

export type ConversationEntry =
  | { id: number; mode: "learner"; message: string; code?: string }
  | { id: number; mode: "discussion"; feedback: string; hint: string | null; snippet: string | null; visualization?: Visualization; walkthrough?: EducationalWalkthrough }
  | ({ id: number; mode: "solution"; visualization?: Visualization; walkthrough?: EducationalWalkthrough } & CodingTutorSolution);

function Prose({ text }: { text: string }) {
  return <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
    {text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((part, index) => {
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return <code key={index} className="rounded bg-[var(--bg-surface-alt)] px-1 py-0.5 text-[0.88em]">{part.slice(1, -1)}</code>;
      }
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      }
      return part;
    })}
  </p>;
}

function CodeBlock({ source, label, onInsert }: { source: string; label: string; onInsert?: () => void }) {
  const [copyStatus, setCopyStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(source);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Clipboard unavailable. Select the code to copy it.");
    }
  }

  return <div className="mt-3 min-w-0 overflow-hidden rounded-2xl bg-[var(--bg-code)] text-[#f8f7f2]">
    <div className="flex items-center justify-between gap-2 border-b border-white/15 px-3 py-1">
      <span className="text-xs font-semibold text-[#ded5f5]">{label}</span>
      <div className="flex flex-wrap justify-end">
        {onInsert && <button type="button" className="min-h-9 rounded-lg px-2 text-xs font-semibold hover:bg-white/10" onClick={onInsert}>Add to editor</button>}
        <button type="button" className="min-h-9 rounded-lg px-2 text-xs font-semibold hover:bg-white/10" onClick={() => void copy()}>Copy code</button>
      </div>
    </div>
    <pre tabIndex={0} aria-label={label} className="max-h-96 overflow-auto p-3 text-xs leading-relaxed sm:text-sm"><code>{source}</code></pre>
    {copyStatus && <p role="status" className="px-3 pb-2 text-xs">{copyStatus}</p>}
  </div>;
}

function LearnerText({ message }: { message: string }) {
  return message.split(/(^```[^\n]*\n[\s\S]*?^```[ \t]*(?=\r?$))/gm).map((part, index) => {
    if (!part.trim()) return null;
    if (index % 2 === 1) {
      const firstBreak = part.indexOf("\n");
      return <CodeBlock key={index} source={part.slice(firstBreak + 1).replace(/\r?\n```[ \t]*$/, "")} label="Shared code" />;
    }
    return <Prose key={index} text={part.trim()} />;
  });
}

function WorkedSolution({ solution, onInsert }: { solution: CodingTutorSolution; onInsert?: () => void }) {
  return <div className="space-y-4">
    <div>
      <h4 className="mb-1 font-semibold">Approach</h4>
      <Prose text={solution.approach} />
    </div>
    <CodeBlock source={solution.source_code} label="Source code" onInsert={onInsert} />
    <div>
      <h4 className="mb-1 font-semibold">Step-by-step explanation</h4>
      <ol className="list-decimal space-y-2 ps-5">{solution.explanation.map((step, index) => <li key={index}><Prose text={step} /></li>)}</ol>
    </div>
    <div>
      <h4 className="mb-1 font-semibold">Example dry run</h4>
      <Prose text={solution.dry_run} />
    </div>
    <dl className="grid gap-2 sm:grid-cols-2">
      <div className="min-w-0 rounded-xl bg-[var(--bg-surface-alt)] p-3">
        <dt className="font-semibold">Time complexity</dt><dd><Prose text={solution.time_complexity} /></dd>
      </div>
      <div className="min-w-0 rounded-xl bg-[var(--bg-surface-alt)] p-3">
        <dt className="font-semibold">Space complexity</dt><dd><Prose text={solution.space_complexity} /></dd>
      </div>
    </dl>
    <div>
      <h4 className="mb-1 font-semibold">Edge cases</h4>
      <ul className="list-disc space-y-2 ps-5">{solution.edge_cases.map((edge, index) => <li key={index}><Prose text={edge} /></li>)}</ul>
    </div>
  </div>;
}

export const TutorMessage = memo(function TutorMessage({ entry, onOfferInsertion, canPlayVisualization, onListen }: {
  entry: ConversationEntry;
  onOfferInsertion?: (candidate: TutorCodeInsertion) => void;
  canPlayVisualization?: boolean;
  onListen?: (entry: Exclude<ConversationEntry, { mode: "learner" }>) => void;
}) {
  if (entry.mode === "learner") {
    return <article className="ms-auto w-fit max-w-[92%] min-w-0 rounded-2xl rounded-se-sm bg-[var(--accent-lavender-soft)] px-4 py-3 text-sm sm:max-w-[80%]">
      <h3 className="mb-1 text-xs font-semibold text-[var(--accent-lavender-strong)]">You</h3>
      <LearnerText message={entry.message} />
      {entry.code && <CodeBlock source={entry.code} label="Shared code" />}
    </article>;
  }

  return <article className={`editorial-card min-w-0 rounded-2xl rounded-ss-sm p-4 text-sm sm:p-5 ${entry.mode === "solution" ? "border-t-4 border-t-[var(--accent-lavender)]" : "me-3 sm:me-12"}`}>
    <h3 className="mb-2 font-semibold text-[var(--accent-lavender-strong)]">
      {entry.mode === "solution" ? "Worked solution" : "PadhAI"}
    </h3>
    {entry.mode === "solution" ? <WorkedSolution solution={entry} onInsert={onOfferInsertion && (() => onOfferInsertion({ source: entry.source_code, kind: "solution" }))} /> : <>
      <Prose text={entry.feedback} />
      {entry.hint && <div className="mt-3 rounded-xl bg-[var(--accent-lavender-soft)] p-3">
        <p className="mb-1 text-xs font-semibold text-[var(--accent-lavender-strong)]">Hint</p>
        <Prose text={entry.hint} />
      </div>}
      {entry.snippet && <CodeBlock source={entry.snippet} label="Illustrative code"
        onInsert={onOfferInsertion ? () => onOfferInsertion({ source: entry.snippet!, kind: "snippet" }) : undefined} />}
    </>}
    {onListen && <button type="button" className="mt-2 min-h-11 rounded-full px-3 text-sm font-semibold underline focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)]"
      onClick={() => onListen(entry)}>Listen <span className="sr-only">to {entry.mode === "solution" ? "worked solution" : "tutor reply"}</span></button>}
    {entry.walkthrough && <WalkthroughCard walkthrough={entry.walkthrough} current={canPlayVisualization} />}
    {entry.visualization && <VisualizationCard visualization={entry.visualization} canPlay={canPlayVisualization} />}
  </article>;
});

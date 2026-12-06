"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { buildFrames } from "@/lib/visualizations/engine";
import { validateWalkthrough, type EducationalWalkthrough } from "@/lib/visualizations/walkthrough";
import { VisualizationFrame } from "./VisualizationCard";

const control = "min-h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold disabled:opacity-45";
const motion = "(prefers-reduced-motion: reduce)";
function subscribeMotion(update: () => void) {
  const query = window.matchMedia?.(motion);
  query?.addEventListener("change", update);
  return () => query?.removeEventListener("change", update);
}
const reducedSnapshot = () => window.matchMedia?.(motion).matches ?? false;
const serverSnapshot = () => false;

export function WalkthroughCard({ walkthrough, current = true }: { walkthrough: EducationalWalkthrough; current?: boolean }) {
  const data = useMemo(() => validateWalkthrough(walkthrough), [walkthrough]);
  if (!data) return null;
  return <WalkthroughPlayback data={data} current={current} />;
}

function WalkthroughPlayback({ data, current }: { data: NonNullable<ReturnType<typeof validateWalkthrough>>; current: boolean }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [selectedCall, setSelectedCall] = useState<number>();
  const reduced = useSyncExternalStore(subscribeMotion, reducedSnapshot, serverSnapshot);
  const canPlay = current && !reduced;
  const [wasPlayable, setWasPlayable] = useState(canPlay);
  if (wasPlayable !== canPlay) {
    setWasPlayable(canPlay);
    setPlaying(false);
  }

  const heading = useId();
  const region = useRef<HTMLElement>(null);
  const activeLine = useRef<HTMLLIElement>(null);
  const sourceViewport = useRef<HTMLOListElement>(null);
  const { frames, lines, walkthrough } = data;
  const last = frames.length - 1;
  const step = frames[Math.min(index, last)];
  const active = canPlay && playing && index < last;
  const snapshot = step.structure && buildFrames({ plan: step.structure, playback: "worked" })?.[0];

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden && region.current?.getClientRects().length) {
        setIndex((value) => value + 1);
        setSelectedCall(undefined);
      } else setPlaying(false);
    }, 1300 / speed);
    return () => window.clearTimeout(timer);
  }, [active, index, speed]);

  useEffect(() => {
    const host = sourceViewport.current;
    const line = activeLine.current;
    if (!host || !line) return;
    const row = line.getBoundingClientRect();
    const bounds = host.getBoundingClientRect();
    if (row.top < bounds.top || row.bottom > bounds.bottom) host.scrollTop += row.top - bounds.top;
  }, [step.line]);

  function goTo(next: number) {
    setPlaying(false);
    setSelectedCall(undefined);
    setIndex(Math.max(0, Math.min(last, next)));
  }

  return <section ref={region} aria-labelledby={heading} className="my-4 min-w-0 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--accent-lavender-soft)] p-3 sm:p-4">
    <header>
      <h4 id={heading} className="text-base font-bold">Educational Dry Run</h4>
      <p className="text-xs text-[var(--text-secondary)]">
        {walkthrough.origin === "deterministic" ? "Deterministic reference example." : "AI-generated illustration."} No code was executed.
        {!current ? " Previous learning topic." : ""}
      </p>
    </header>
    <p aria-live={active ? "off" : "polite"} className="break-words">
      <strong>Step {index + 1} of {frames.length}</strong>
      {index === last && <span> · {walkthrough.playback === "guided" ? "End of guided preview" : "End of walkthrough"}</span>}
      <span dir="auto" className="block">{step.explanation}</span>
    </p>
    <div role="group" aria-label="Dry run playback" className="flex flex-wrap items-center gap-2">
      <button type="button" className={control} disabled={index === 0} onClick={() => goTo(index - 1)}>Previous</button>
      <button type="button" className={control} disabled={index >= last} onClick={() => goTo(index + 1)}>Next</button>
      <button type="button" className={control} onClick={() => goTo(0)}>Restart</button>
      {canPlay && last > 0 && <>
        <button type="button" className={control} onClick={() => {
          if (!active && index === last) goTo(0);
          setPlaying(!active);
        }}>{active ? "Pause" : "Play"}</button>
        <label className="flex items-center gap-1 text-xs">Speed
          <select className={control} value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
            <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
          </select>
        </label>
      </>}
    </div>
    {last > 0 && <label className="block text-xs">Dry run timeline
      <input className="block w-full accent-[var(--accent-lavender-strong)]" type="range" min={1} max={last + 1} value={index + 1}
        aria-valuetext={`Step ${index + 1} of ${last + 1}`} onChange={(event) => goTo(Number(event.target.value) - 1)} />
    </label>}
    <div className="grid min-w-0 items-start gap-3 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="text-xs font-semibold">Source snapshot · line {step.line}</p>
        <ol ref={sourceViewport} tabIndex={0} aria-label="Source snapshot" className="mt-1 max-h-48 overflow-auto rounded-xl bg-[var(--bg-code)] p-2 font-mono text-xs text-[#f8f7f2]">
          {lines.map((line, i) => <li key={i} ref={i + 1 === step.line ? activeLine : undefined}
            aria-current={i + 1 === step.line ? "step" : undefined}
            className={`flex min-w-max whitespace-pre px-1 ${i + 1 === step.line ? "bg-white/20" : ""}`}>
            <span aria-label={`Line ${i + 1}`} className="me-3 w-7 shrink-0 text-end text-[#ded5f5]">{i + 1}</span><code>{line || " "}</code>
          </li>)}
        </ol>
      </div>
      <div className="min-w-0 space-y-2">
        {step.variables?.length ? <dl aria-label="Illustrated variables" className="grid grid-cols-2 gap-1">
          {step.variables.map(({ name, value }) => <div key={name} className="min-w-0 break-words rounded-lg bg-[var(--bg-surface)] p-2">
            <dt dir="auto" className="text-xs font-semibold">{name}</dt>
            <dd dir="auto"><code>{typeof value === "string" ? JSON.stringify(value) : String(value)}</code>
              {step.changed.includes(name) && <span className="ms-1 text-xs">Updated</span>}</dd>
          </div>)}
        </dl> : null}
        {step.condition && <p className="break-words">Condition <code>{step.condition.expression}</code> · {String(step.condition.result)}</p>}
        {step.iteration && <p>Loop iteration {step.iteration}</p>}
        {step.output && <p className="break-words">Conceptual output <code>{step.output}</code></p>}
      </div>
    </div>
    {step.stack.length > 0 && <details className="rounded-xl bg-[var(--bg-surface)] px-3 py-2">
      <summary className="cursor-pointer font-semibold">Conceptual call stack ({step.stack.length})</summary>
      <ol className="mt-1 list-decimal space-y-1 ps-5">{step.stack.map((call, i) => <li key={i}>
        <button type="button" aria-pressed={(selectedCall ?? step.stack.length - 1) === i}
          className={`${control} max-w-full break-all text-start aria-pressed:border-[var(--accent-lavender-strong)]`}
          onClick={() => setSelectedCall(i)}>{call}{i === step.stack.length - 1 ? " · Active" : ""}</button>
      </li>)}</ol>
      <p className="mt-1 break-words text-xs" role="status">
        {selectedCall === undefined || selectedCall === step.stack.length - 1
          ? "The variable cards describe the active step."
          : `${step.stack[selectedCall]} is a caller. Its local values are not shown in this step.`}
      </p>
    </details>}
    {step.structure && snapshot && <VisualizationFrame plan={step.structure}
      frame={step.activeIndex === undefined ? snapshot : { ...snapshot, active: [snapshot.items[step.activeIndex].id] }} />}
  </section>;
}

"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { buildFrames, frameCaption, layeredPositions, validateVisualization, type Edge, type Item } from "@/lib/visualizations/engine";
import type { Visualization, VisualizationPlan } from "@/lib/visualizations/schema";

type Frame = NonNullable<ReturnType<typeof buildFrames>>[number];
type Position = { x: number; y: number };

const button = "min-h-10 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold disabled:opacity-45";
const motionPreference = "(prefers-reduced-motion: reduce)";
function subscribeMotion(update: () => void) {
  const query = window.matchMedia?.(motionPreference);
  query?.addEventListener("change", update);
  return () => query?.removeEventListener("change", update);
}
const motionSnapshot = () => window.matchMedia?.(motionPreference).matches ?? false;
const serverSnapshot = () => false;

function marker(frame: Frame, id: string) {
  if (frame.active?.includes(id)) return "● Active";
  if (frame.sorted?.includes(id)) return "✓ Sorted";
  if (frame.visited?.includes(id)) return "✓ Visited";
  return undefined;
}

function Sequence({ frame, stack }: { frame: Frame; stack: boolean }) {
  const items = frame.items.map((item, index) => ({ item, index }));
  if (stack) items.reverse();
  return <div className="overflow-x-auto p-1" tabIndex={0} aria-label="Indexed values">
    <ol className={`flex w-max min-w-0 gap-2 ${stack ? "flex-col" : ""}`}>
      {items.map(({ item, index }) => {
        const state = marker(frame, item.id);
        const inRange = !!frame.range && index >= frame.range[0] && index <= frame.range[1];
        return <li key={item.id}
          className={`w-24 rounded-xl border p-2 text-center motion-safe:transition-colors ${state || inRange ? "border-[var(--accent-lavender)] bg-[var(--accent-lavender-soft)]" : "border-[var(--border-hairline)] bg-[var(--bg-surface)]"}`}>
          <div className="font-mono text-xs text-[var(--text-secondary)]">[{index}]</div>
          <div dir="auto" className="break-words font-semibold">{item.value}</div>
          {(item.role || state || inRange) && <div className="mt-1 text-xs">{[state, item.role, inRange && "In range"].filter(Boolean).join(" · ")}</div>}
        </li>;
      })}
    </ol>
    {items.length === 0 && <p>Empty structure</p>}
  </div>;
}

function Table({ frame, rows, cols }: { frame: Frame; rows: number; cols: number }) {
  const items = new Map(frame.items.map((item) => [item.id, item.value]));
  return <div className="overflow-x-auto p-1" tabIndex={0} aria-label="Dynamic programming table">
    <table className="border-separate border-spacing-1 text-center text-xs">
      <thead><tr><th scope="col">Row</th>{Array.from({ length: cols }, (_, col) => <th key={col} scope="col">{col}</th>)}</tr></thead>
      <tbody>{Array.from({ length: rows }, (_, row) => <tr key={row}>
        <th scope="row" className="pe-2">{row}</th>
        {Array.from({ length: cols }, (_, col) => {
          const id = `${row},${col}`;
          const status = frame.active?.includes(id) ? "● Active" : frame.visited?.includes(id) ? "↗ Dependency" : "";
          return <td key={col} className={`min-w-16 max-w-28 rounded-lg border p-2 [overflow-wrap:anywhere] ${status ? "border-[var(--accent-lavender)] bg-[var(--accent-lavender-soft)]" : "border-[var(--border-hairline)]"}`}>
            {items.get(id) ?? <span aria-label="Unset">·</span>}{status && <div>{status}</div>}
          </td>;
        })}</tr>)}
      </tbody>
    </table>
  </div>;
}

function diagramLayout(items: Item[], edges: Edge[], kind: string) {
  if (kind === "tree" || kind === "recursion") return layeredPositions(items, edges);
  const points = new Map<string, Position>();
  if (kind === "list") {
    items.forEach((item, i) => points.set(item.id, { x: 66 + i * 138, y: 70 }));
    return { points, width: Math.max(180, items.length * 138), height: 150 };
  }
  const radius = Math.max(85, items.length * 17);
  const center = radius + 66;
  items.forEach((item, index) => {
    const angle = index / items.length * 2 * Math.PI - Math.PI / 2;
    points.set(item.id, { x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle) });
  });
  return { points, width: center * 2, height: center * 2 };
}

function Diagram({ frame, reference, title, kind }: { frame: Frame; reference: Frame; title: string; kind: string }) {
  const arrow = useId();
  const base = kind === "list" ? frame : reference;
  const { points, width, height } = useMemo(() => diagramLayout(base.items, base.edges ?? [], kind), [base, kind]);
  const values = new Map(frame.items.map(({ id, value }) => [id, value]));
  const edges = frame.edges ?? [];
  const roles = frame.items.filter((item) => item.role);
  const currentCall = kind === "recursion" && frame.active?.[0];
  const callStack: string[] = [];
  if (currentCall) {
    let at: string | undefined = currentCall;
    while (at) {
      callStack.unshift(String(values.get(at)));
      const child: string = at;
      at = edges.find((edge) => edge.to === child)?.from;
    }
  }
  const short = (label: string) => label.length > 13 ? `${label.slice(0, 12)}…` : label;

  return <>
    <div className="overflow-x-auto rounded-xl bg-[var(--bg-surface)]" tabIndex={0} aria-label={`${title} diagram viewport`}>
      <svg width={width} height={height} role="img" aria-label={title} className="block max-w-none text-[var(--text-secondary)]">
        <defs><marker id={arrow} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L8 4 L0 8 Z" fill="currentColor" />
        </marker></defs>
        {edges.map((edge) => {
          const from = points.get(edge.from), to = points.get(edge.to);
          if (!from || !to) return null;
          const distance = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          const dx = (to.x - from.x) / distance, dy = (to.y - from.y) / distance;
          const reverse = edges.some((other) => other.from === edge.to && other.to === edge.from);
          const shift = reverse ? 8 : 0;
          const trim = Math.min(distance / 3, 55, 24 / Math.max(0.01, Math.abs(dy)));
          const x1 = from.x + dx * trim - dy * shift, x2 = to.x - dx * trim - dy * shift;
          const y1 = from.y + dy * trim + dx * shift, y2 = to.y - dy * trim + dx * shift;
          const label = edge.weight ?? (kind === "list" ? edge.direction === "backward" ? "prev" : "next" : edge.side);
          return <g key={`${edge.from}:${edge.to}`}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor"
              strokeWidth={edge.highlighted ? 3 : 1.5} strokeDasharray={edge.highlighted ? "5 2" : undefined}
              markerEnd={edge.direction ? `url(#${arrow})` : undefined} />
            {label !== undefined && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} textAnchor="middle" fontSize="10"
              fill="currentColor" stroke="var(--bg-surface)" strokeWidth="3" paintOrder="stroke">{label}</text>}
          </g>;
        })}
        {frame.items.map((item) => {
          const point = points.get(item.id);
          if (!point) return null;
          const status = marker(frame, item.id);
          return <g key={item.id} transform={`translate(${point.x},${point.y})`}>
            <title>{[item.id, item.value, item.role, status].filter(Boolean).join(" · ")}</title>
            <rect x="-51" y="-21" width="102" height="42" rx="10" fill={status ? "var(--accent-lavender-soft)" : "var(--bg-page)"}
              stroke={status ? "var(--accent-lavender-strong)" : "var(--border-strong)"} strokeWidth={status ? 2 : 1} />
            <text y="4" textAnchor="middle" fontSize="12" fill="var(--text-primary)">{short(String(item.value))}</text>
            {(status || item.role) && <text y="36" textAnchor="middle" fontSize="10" fill="var(--text-primary)">{short(status ?? item.role!)}</text>}
          </g>;
        })}
        {!frame.items.length && <text x="15" y="35" fill="currentColor">Empty list · head = null</text>}
      </svg>
    </div>
    {frame.frontier && <p className="mt-2 break-words text-xs">
      <strong>Queue after this visit</strong> · {frame.frontier.map((id) => values.get(id)).join(" → ") || "Empty"}
    </p>}
    {callStack.length > 0 && <p className="mt-2 break-words text-xs">
      <strong>Call stack</strong> · {callStack.join(" → ")}
    </p>}
    {kind === "list" && roles.length > 0 && <ul aria-label="List pointers" className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {roles.map((item) => <li key={item.id} className="break-words">{item.value} · {item.role}</li>)}
    </ul>}
    <details className="mt-2 text-xs">
      <summary className="w-fit cursor-pointer">Read nodes and relationships</summary>
      <ul className="mt-2 space-y-1 break-words ps-4">
        {frame.items.map((item) => <li key={item.id}>{item.id} · {item.value}{item.role ? ` · ${item.role}` : ""}{marker(frame, item.id) ? ` · ${marker(frame, item.id)}` : ""}</li>)}
        {edges.map((edge) => <li key={`${edge.from}:${edge.to}`}>
          {values.get(edge.from)} {kind === "graph" && !edge.direction ? "—" : "→"} {values.get(edge.to)}
          {edge.weight !== undefined ? ` · weight ${edge.weight}` : ""}
          {edge.side ? ` · ${edge.side} child` : ""}
          {edge.direction === "backward" ? " · previous" : ""}
          {edge.highlighted ? " · traversal edge" : ""}
        </li>)}
      </ul>
    </details>
  </>;
}

export function VisualizationFrame({ plan, frame, reference = frame }: { plan: VisualizationPlan; frame: Frame; reference?: Frame }) {
  if (plan.type === "dp") return <Table frame={frame} rows={plan.rows} cols={plan.cols} />;
  if (["array", "algorithm", "linear"].includes(plan.type)) {
    return <Sequence frame={frame} stack={plan.type === "linear" && plan.structure === "stack"} />;
  }
  return <Diagram frame={frame} reference={reference} title={plan.title} kind={plan.type} />;
}

export function VisualizationCard({ visualization, canPlay = true }: { visualization: Visualization; canPlay?: boolean }) {
  const frames = useMemo(() => {
    const checked = validateVisualization(visualization.plan, visualization.playback);
    return checked ? buildFrames(checked) : null;
  }, [visualization]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [open, setOpen] = useState(true);
  const reducedMotion = useSyncExternalStore(subscribeMotion, motionSnapshot, serverSnapshot);
  const region = useRef<HTMLElement>(null);
  const controlsId = useId();
  const [wasPlayable, setWasPlayable] = useState(canPlay && !reducedMotion);
  const playable = canPlay && !reducedMotion;
  if (wasPlayable !== playable) {
    setWasPlayable(playable);
    if (!playable && playing) setPlaying(false);
  }
  const total = frames?.length ?? 0;
  const active = playing && playable && open && step < total - 1;

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden && region.current?.getClientRects().length) setStep((value) => value + 1);
      else setPlaying(false);
    }, 1150 / speed);
    return () => window.clearTimeout(timer);
  }, [active, speed, step]);

  if (!frames) return null;
  const frame = frames[Math.min(step, total - 1)];
  const { plan } = visualization;
  const navigate = (index: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(index, total - 1)));
  };

  return <section ref={region} className="my-4 min-w-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--accent-lavender-soft)] p-3 sm:p-4"
    aria-label={plan.title}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--accent-lavender-strong)]">Educational visualization</p>
        <h4 dir="auto" className="mt-1 break-words text-base font-bold">{plan.title}</h4>
      </div>
      <button type="button" className={button} aria-expanded={open} aria-controls={controlsId}
        onClick={() => { setOpen(!open); setPlaying(false); }}>{open ? "Collapse visualization" : "Expand visualization"}</button>
    </div>
    {open && <div id={controlsId} className="mt-2 min-w-0 space-y-3">
      <p dir="auto" className="break-words text-sm text-[var(--text-secondary)]">{plan.description}</p>
      <VisualizationFrame plan={plan} frame={frame} reference={frames[total - 1]} />
      {total > 1 && <>
        <p aria-live={active ? "off" : "polite"} className="break-words text-sm">
          <strong>Step {step + 1} of {total}</strong> · {frameCaption(frame, plan.locale)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button className={button} type="button" disabled={!step} onClick={() => navigate(step - 1)}>Previous</button>
          <button className={button} type="button" disabled={step === total - 1} onClick={() => navigate(step + 1)}>Next</button>
          <button className={button} type="button" onClick={() => navigate(0)}>Restart</button>
          {!reducedMotion && canPlay && <button className={button} type="button" onClick={() => {
            if (active) setPlaying(false);
            else { if (step === total - 1) setStep(0); setPlaying(true); }
          }}>{active ? "Pause" : "Play"}</button>}
          {!reducedMotion && canPlay && <label className="inline-flex items-center gap-1 text-xs">Speed
            <select className={button} value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
              <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
            </select>
          </label>}
        </div>
        <label className="block text-xs">Timeline
          <input aria-valuetext={`Step ${step + 1} of ${total}`} type="range" min={1} max={total} value={step + 1}
            className="block w-full accent-[var(--accent-lavender-strong)]"
            onChange={(event) => navigate(Number(event.target.value) - 1)} />
        </label>
      </>}
    </div>}
  </section>;
}

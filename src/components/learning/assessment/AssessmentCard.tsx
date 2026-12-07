"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { AssessmentAction, AssessmentAnswer, AssessmentView } from "@/lib/assessment/contract";
import { dispatchWithMemory, rememberInBrowser } from "@/lib/learning-memory/storage";
import { requestCodingTutor } from "@/lib/frontend/coding-tutor-client";
import { validateVisualization } from "@/lib/visualizations/engine";
import { VisualizationCard } from "../visualizations/VisualizationCard";

const button = "min-h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)] disabled:opacity-45";
const outcomeLabel = { correct: "Correct", partial: "Partly correct", needs_practice: "Needs more practice" };

interface Props {
  assessment: AssessmentView;
  sessionId: string;
  busy: boolean;
  onChange: (result: AssessmentView | null) => void;
  onRetry: (concept: string) => void;
}

export function AssessmentCard(props: Props) {
  const key = `${props.assessment.id}:${props.assessment.questionIndex}`;
  return <CurrentQuestion key={key} {...props} />;
}

function CurrentQuestion({ assessment, sessionId, busy, onChange, onRetry }: Props) {
  const heading = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [answer, setAnswer] = useState<AssessmentAnswer>();
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(() => Date.now() >= assessment.expiresAt);
  const [message, setMessage] = useState("");
  const request = useRef<AbortController | null>(null);
  const { question, result, summary } = assessment;
  const plan = useMemo(() => question.diagram === undefined ? undefined : validateVisualization(question.diagram, "guided"), [question.diagram]);
  const locked = busy || pending || expired || !!result;

  useEffect(() => () => {
    const controller = request.current;
    request.current = null;
    controller?.abort();
  }, []);

  useEffect(() => {
    if (assessment.questionIndex > 0) titleRef.current?.focus();
  }, [assessment.questionIndex]);

  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, assessment.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [assessment.expiresAt]);

  async function send(action: AssessmentAction["action"]) {
    if (request.current || busy) return;
    if (expired) {
      if (action === "assess_dismiss") onChange(null);
      return;
    }
    if (action === "assess_answer" && (answer === undefined || (Array.isArray(answer) && !answer.length)
      || (typeof answer === "string" && !answer.trim()))) return;
    const shared = { session_id: sessionId, assessment_id: assessment.id };
    let ticket: string | undefined;
    const payload: AssessmentAction = action === "assess_answer" ? {
      ...shared, action, question_index: assessment.questionIndex, answer: answer!,
    } : action === "assess_next" ? { ...shared, action, question_index: assessment.questionIndex } : { ...shared, action };
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setMessage("");
    try {
      const reply = await (payload.action === "assess_answer"
        ? dispatchWithMemory(controller.signal, (saved) => {
          ticket = saved?.generation;
          return requestCodingTutor(ticket ? { ...payload, remember: true } : payload, controller.signal);
        })
        : requestCodingTutor(payload, controller.signal));
      if (request.current !== controller) return;
      if (reply.mode === "assessment") {
        if (ticket) rememberInBrowser(ticket, reply.memoryEvent, () => setMessage("This result could not be saved to learning memory."));
        onChange(reply.assessment);
      }
      else setMessage("Practice is temporarily unavailable. Please try again.");
    } catch (error) {
      if (request.current === controller) setMessage(error instanceof Error ? error.message : "Practice is temporarily unavailable.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return <section aria-labelledby={heading} className="mx-4 my-3 min-w-0 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--accent-lavender-soft)] p-3 sm:mx-5 sm:p-4">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 ref={titleRef} id={heading} tabIndex={-1} className="font-bold">{assessment.total > 1 ? "Practice quiz" : "Concept practice"}</h3>
        <p className="break-words text-xs text-[var(--text-secondary)]" dir="auto">
          {question.concept} · {question.difficulty} · Question {assessment.questionIndex + 1} of {assessment.total}
        </p>
      </div>
      <button className={button} type="button" disabled={pending || busy}
        onClick={() => void send("assess_dismiss")}>{result || expired ? "Dismiss practice" : "Skip practice"}</button>
    </header>
    <p className="break-words font-medium" dir="auto">{question.prompt}</p>
    {question.source && <pre tabIndex={0} aria-label="Practice code sample"
      className="max-h-40 overflow-auto rounded-xl bg-[var(--bg-code)] p-2 text-xs text-[#f8f7f2]"><code>{question.source}</code></pre>}
    {plan ? <VisualizationCard visualization={plan} canPlay={false} /> : null}

    {!result && !expired && <form onSubmit={(event) => { event.preventDefault(); if (!locked) void send("assess_answer"); }} className="space-y-3">
      {question.type === "short" ? <label className="block text-sm">
        Your reasoning
        <textarea className="mt-1 block w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-page)] p-2"
          rows={3} maxLength={1200} value={typeof answer === "string" ? answer : ""} onChange={(event) => setAnswer(event.target.value)}
          readOnly={locked} dir="auto" />
      </label> : <fieldset disabled={locked} className="min-w-0 space-y-2">
        <legend className="text-sm font-semibold">{question.type === "multiple" ? "Select all that apply" : "Choose one answer"}</legend>
        {(question.type === "boolean" ? ["True", "False"] : question.options).map((option, i) => {
          const value = question.type === "boolean" ? i === 0 : i;
          const multiple = question.type === "multiple";
          const chosen = multiple ? (Array.isArray(answer) ? answer : []) : [];
          return <label key={i} className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
            <input name={heading} type={multiple ? "checkbox" : "radio"} className="size-4 shrink-0 accent-[var(--accent-lavender-strong)]"
              checked={multiple ? chosen.includes(i) : answer === value}
              onChange={() => setAnswer(multiple ? chosen.includes(i) ? chosen.filter((item) => item !== i) : [...chosen, i] : value)} />
            <span dir="auto" className="min-w-0 break-words">{option}</span>
          </label>;
        })}
      </fieldset>}
      <button className={button} type="submit" disabled={locked || answer === undefined ||
        (Array.isArray(answer) && !answer.length) || (typeof answer === "string" && !answer.trim())}>Submit answer</button>
    </form>}

    {pending && <p role="status" className="text-sm">Updating practice…</p>}
    {message && <p role="alert" className="break-words text-sm">{message}</p>}
    {expired && <p role="status" className="text-sm">This practice card has expired. You can request another question.</p>}
    {result && <div className="space-y-2 rounded-xl bg-[var(--bg-surface)] p-3" role="status">
      <p className="font-bold">{outcomeLabel[result.outcome]}</p>
      <p className="text-xs text-[var(--text-secondary)]">{result.method === "objective"
        ? "Checked against this question’s answer key"
        : "AI-assisted feedback. Other valid reasoning may be possible."}</p>
      <p dir="auto" className="whitespace-pre-wrap break-words">{result.feedback}</p>
      {result.nextFocus && <p dir="auto" className="break-words text-sm">{result.nextFocus}</p>}
    </div>}
    {summary && assessment.total > 1 && <p className="text-sm" role="status">Quiz complete · {summary.map((outcome) => outcomeLabel[outcome]).join(" · ")}</p>}
    {(result || expired) && <div className="flex flex-wrap gap-2">
      {!expired && !summary && <button className={button} type="button" disabled={busy || pending} onClick={() => void send("assess_next")}>Next question</button>}
      <button className={button} type="button" disabled={busy || pending} onClick={() => onRetry(question.concept)}>Draft similar practice request</button>
    </div>}
  </section>;
}

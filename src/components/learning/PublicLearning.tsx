"use client";

import dynamic from "next/dynamic";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { PUBLIC_LESSONS } from "@/lib/shared/public-lessons";
import { searchWalkthrough } from "@/lib/visualizations/walkthrough";
import { topicKey } from "@/lib/learning-memory/contract";
import { browserMemory, rememberInBrowser } from "@/lib/learning-memory/storage";
import { PlaybackControls } from "./voice/PlaybackControls";
import { useTutorPlayback } from "./voice/useTutorPlayback";

const Editor = dynamic(() => import("./editor/CodingEditorPanel").then((m) => m.CodingEditorPanel), { loading: () => <p role="status">Loading editor…</p> });
const Lab = dynamic(() => import("./ExecutionLabStage").then((m) => m.ExecutionLabStage), { loading: () => <p role="status">Loading Binary Search Lab…</p> });
const Diagram = dynamic(() => import("./visualizations/VisualizationCard").then((m) => m.VisualizationCard));
const Walkthrough = dynamic(() => import("./visualizations/WalkthroughCard").then((m) => m.WalkthroughCard));
const Dashboard = dynamic(() => import("./LearningDashboard").then((m) => m.LearningDashboard), { ssr: false, loading: () => <p role="status">Opening learning memory…</p> });
const control = "min-h-11 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)] aria-pressed:bg-[var(--accent-lavender-soft)] disabled:opacity-45";
const lessonIndex = (key: string) => PUBLIC_LESSONS.findIndex((item) => topicKey(item.title) === key);
const ignore = () => {};

export function PublicLearning({ visible }: { visible: boolean }) {
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<"lesson" | "editor" | "lab">("lesson");
  const [hasEditor, setHasEditor] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [memory, setMemory] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [graded, setGraded] = useState<number>();
  const [saveError, setSaveError] = useState(false);
  const memoryButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const playback = useTutorPlayback(ignore);
  const clearAudio = playback.clear;
  const lesson = PUBLIC_LESSONS[index];
  const visualization = { plan: lesson.plan, playback: "worked" as const };
  const walkthrough = searchWalkthrough(visualization);

  useLayoutEffect(() => { if (!visible) { clearAudio(); return; } heading.current?.focus(); }, [visible, clearAudio]);

  function changeView(next: typeof view) {
    clearAudio();
    if (next === "editor") setHasEditor(true);
    setView(next);
  }

  function selectLesson(next: number) {
    if (next < 0) return;
    if (next !== index) { setChoice(undefined); setGraded(undefined); }
    setIndex(next);
    changeView("lesson");
    heading.current?.focus();
  }

  const closeMemory = useCallback(() => {
    setMemory(false);
    requestAnimationFrame(() => memoryButton.current?.focus());
  }, []);

  function grade() {
    if (choice === undefined || graded !== undefined) return;
    setGraded(choice);
    const current = browserMemory.read().memory;
    if (current?.enabled) rememberInBrowser(current.generation, {
      id: crypto.randomUUID(), topic: lesson.title,
      practice: { concept: lesson.title, outcome: choice === lesson.answer ? "correct" : "needs_practice", method: "objective", difficulty: "introductory" },
    }, () => setSaveError(true));
  }

  return <section aria-labelledby="public-lab" className="hero-wash">
    <div className={`mx-auto space-y-5 px-4 py-7 sm:px-8 ${view === "editor" && expanded ? "max-w-[96rem]" : "max-w-6xl"}`}>
      <h1 ref={heading} id="public-lab" tabIndex={-1} className="text-3xl font-extrabold">Learning Lab</h1>
      <p className="text-sm text-[var(--text-secondary)]">Explore curated examples and practice in your browser. Live AI tutoring is unavailable in this public release.</p>
      <nav aria-label="Learning tools" className="flex flex-wrap gap-2">
        <button type="button" className={control} aria-pressed={view === "lesson"} onClick={() => changeView("lesson")}>Lessons</button>
        <button type="button" className={control} aria-pressed={view === "editor"} onClick={() => changeView("editor")}>Code editor</button>
        <button type="button" className={control} aria-pressed={view === "lab"} onClick={() => changeView("lab")}>Binary Search Lab</button>
        <button ref={memoryButton} type="button" className={control} aria-haspopup="dialog" onClick={() => setMemory(true)}>Learning memory</button>
      </nav>
      {view === "lesson" && <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Curated lessons" className="flex flex-wrap content-start gap-2 lg:flex-col">
          {PUBLIC_LESSONS.map((item, i) => <button key={item.title} type="button" className={control} aria-pressed={i === index} onClick={() => selectLesson(i)}>{item.title}</button>)}
        </nav>
        <article className="editorial-card min-w-0 space-y-4 rounded-2xl p-4 sm:p-6">
          <h2 className="text-2xl font-bold">{lesson.title}</h2>
          <p className="leading-relaxed">{lesson.explanation}</p>
          {playback.supported && <button type="button" className={control} onClick={() => playback.play({
            id: index, mode: "discussion", feedback: lesson.explanation, hint: null, snippet: null,
          })}>Listen to lesson</button>}
          <PlaybackControls playback={playback} />
          {view === "lesson" && visible && <Diagram key={index} visualization={visualization} canPlay />}
          {walkthrough && visible && <Walkthrough walkthrough={walkthrough} current />}
          <form className="space-y-3 border-t border-[var(--border-hairline)] pt-4" onSubmit={(event) => { event.preventDefault(); grade(); }}>
            <fieldset className="space-y-1" disabled={graded !== undefined}>
              <legend className="font-semibold">{lesson.question}</legend>
              {lesson.options.map((option, i) => <label key={option} className="flex min-h-11 items-center gap-2">
                <input type="radio" name="practice" checked={choice === i} onChange={() => setChoice(i)} /> {option}
              </label>)}
            </fieldset>
            {graded === undefined ? <button className={control} type="submit" disabled={choice === undefined}>Check answer</button>
              : <><p role="status">{graded === lesson.answer ? "Correct." : "Try tracing it once more."} {lesson.rationale}</p>
                <button type="button" className={control} onClick={() => { setChoice(undefined); setGraded(undefined); }}>Practice again</button></>}
            {saveError && <p role="status">This result could not be saved on this device.</p>}
          </form>
        </article>
      </div>}
      {hasEditor && <div hidden={view !== "editor"}><Editor scope={0} busy={false} expanded={expanded} insertion={null}
        onToggleExpanded={() => setExpanded((value) => !value)} onCollapse={() => changeView("lesson")} onDismissInsertion={ignore} /></div>}
      {view === "lab" && visible && <Lab backLabel="Back to lessons" onBackToGuidance={() => changeView("lesson")} />}
      {memory && visible && <Dashboard publicMode resumeBlocked={false} canResume={(key) => lessonIndex(key) >= 0}
        onClose={closeMemory} onResume={(key) => { closeMemory(); selectLesson(lessonIndex(key)); }} />}
    </div>
  </section>;
}

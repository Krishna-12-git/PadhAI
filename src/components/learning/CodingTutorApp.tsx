"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { LandingStage } from "@/components/landing/LandingStage";
import { AppFooter } from "@/components/layout/AppFooter";
import { AppHeader } from "@/components/layout/AppHeader";

const CodingTutorWorkspace = dynamic(
  () => import("./CodingTutorWorkspace").then((module) => module.CodingTutorWorkspace),
  { loading: () => <p role="status" className="p-8 text-center">Opening the Coding Tutor…</p> }
);

const PublicLearning = dynamic(() => import("./PublicLearning").then((module) => module.PublicLearning), {
  loading: () => <p role="status" className="p-8 text-center">Opening the learning lab…</p>,
});

export function CodingTutorApp({ localAI = false }: { localAI?: boolean }) {
  const [inWorkspace, setInWorkspace] = useState(false);
  const [hasVisited, setHasVisited] = useState(false);
  const landingScroll = useRef<number>(0);
  useEffect(() => () => window.cancelAnimationFrame(landingScroll.current), []);

  const openWorkspace = useCallback(() => {
    window.cancelAnimationFrame(landingScroll.current);
    setHasVisited(true);
    setInWorkspace(true);
    window.scrollTo({ top: 0 });
  }, []);

  const openLanding = useCallback((howItWorks = false) => {
    window.cancelAnimationFrame(landingScroll.current);
    setInWorkspace(false);
    landingScroll.current = window.requestAnimationFrame(() => {
      if (howItWorks) document.getElementById("how-it-works")?.scrollIntoView();
      else window.scrollTo({ top: 0 });
    });
  }, []);

  return <>
    <AppHeader publicMode={!localAI} activeStage={inWorkspace ? "guidance" : "landing"} onNavigateLanding={openLanding} onNavigateLab={openWorkspace} />
    <main id="main-content" tabIndex={-1} className="min-h-[72vh]">
      {!inWorkspace && <LandingStage publicMode={!localAI} hasStartedRun={hasVisited} onStartLearning={openWorkspace} />}
      {hasVisited && <div hidden={!inWorkspace}>{localAI ? <CodingTutorWorkspace /> : <PublicLearning visible={inWorkspace} />}</div>}
    </main>
    <AppFooter publicMode={!localAI} />
  </>;
}

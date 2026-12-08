"use client";

import { useEffect, useRef } from "react";
import styles from "./AmbientBackground.module.css";

interface AmbientBackgroundProps {
  calm?: boolean;
}

const PARTICLES = [
  { cx: 120, cy: 110, r: 1.8, kind: "a", delay: "0s" },
  { cx: 265, cy: 195, r: 1.4, kind: "b", delay: "-2.1s" },
  { cx: 430, cy: 86, r: 2.1, kind: "c", delay: "-4.4s" },
  { cx: 590, cy: 162, r: 1.5, kind: "a", delay: "-1.3s" },
  { cx: 740, cy: 92, r: 2.2, kind: "b", delay: "-5.7s" },
  { cx: 880, cy: 205, r: 1.6, kind: "c", delay: "-3.2s" },
  { cx: 1030, cy: 130, r: 1.9, kind: "a", delay: "-6.1s" },
  { cx: 175, cy: 360, r: 1.5, kind: "c", delay: "-2.8s" },
  { cx: 340, cy: 430, r: 2.0, kind: "a", delay: "-4.9s" },
  { cx: 520, cy: 335, r: 1.4, kind: "b", delay: "-0.9s" },
  { cx: 690, cy: 420, r: 1.8, kind: "c", delay: "-5.1s" },
  { cx: 845, cy: 355, r: 2.1, kind: "a", delay: "-1.7s" },
  { cx: 990, cy: 440, r: 1.5, kind: "b", delay: "-3.9s" },
  { cx: 230, cy: 610, r: 1.9, kind: "b", delay: "-4.2s" },
  { cx: 465, cy: 575, r: 1.4, kind: "c", delay: "-1.1s" },
  { cx: 660, cy: 635, r: 2.0, kind: "a", delay: "-6.4s" },
  { cx: 910, cy: 590, r: 1.7, kind: "b", delay: "-2.4s" },
] as const;

export function AmbientBackground({ calm = false }: AmbientBackgroundProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = rootRef.current;
    const host = node?.parentElement;
    if (!node || !host || typeof window === "undefined") return;

    const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return;

    let frame = 0;
    let nextX = 50;
    let nextY = 30;

    const commit = () => {
      frame = 0;
      node.style.setProperty("--px", `${nextX.toFixed(2)}%`);
      node.style.setProperty("--py", `${nextY.toFixed(2)}%`);
      node.style.setProperty("--parallax-x", `${((nextX - 50) * -0.16).toFixed(2)}px`);
      node.style.setProperty("--parallax-y", `${((nextY - 50) * -0.16).toFixed(2)}px`);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      nextX = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
      nextY = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
      if (!frame) frame = window.requestAnimationFrame(commit);
    };

    host.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      host.removeEventListener("pointermove", onPointerMove);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={styles.ambient}
      data-calm={calm ? "true" : "false"}
    >
      <div className={styles.dotGrid} />
      <div className={styles.radialGlow} />
      <div className={styles.pointerGlow} />
      <svg
        className={styles.particles}
        viewBox="0 0 1200 720"
        preserveAspectRatio="xMidYMid slice"
      >
        {PARTICLES.map((particle, index) => (
          <circle
            key={index}
            cx={particle.cx}
            cy={particle.cy}
            r={particle.r}
            className={`${styles.particle} ${styles[`particle_${particle.kind}`]}`}
            style={{ animationDelay: particle.delay }}
          />
        ))}
      </svg>
    </div>
  );
}

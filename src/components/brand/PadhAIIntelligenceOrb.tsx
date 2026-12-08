"use client";

import { useId } from "react";
import { PadhAILogoIcon } from "./PadhAILogo";
import styles from "./PadhAIIntelligenceOrb.module.css";

interface PadhAIIntelligenceOrbProps {
  className?: string;
}

export function PadhAIIntelligenceOrb({ className = "" }: PadhAIIntelligenceOrbProps) {
  const glowId = useId();
  const ringGradA = useId();
  const ringGradB = useId();

  return (
    <div className={`${styles.orb} ${className}`} aria-hidden="true">
      <div className={styles.halo} />

      <svg viewBox="0 0 140 140" className={styles.orbitLayer}>
        <defs>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(196, 181, 253, 0.35)" />
            <stop offset="65%" stopColor="rgba(139, 92, 246, 0.08)" />
            <stop offset="100%" stopColor="rgba(139, 92, 246, 0)" />
          </radialGradient>
          <linearGradient id={ringGradA} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(196, 181, 253, 0.72)" />
            <stop offset="50%" stopColor="rgba(139, 92, 246, 0.14)" />
            <stop offset="100%" stopColor="rgba(167, 139, 250, 0.55)" />
          </linearGradient>
          <linearGradient id={ringGradB} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(167, 139, 250, 0.52)" />
            <stop offset="50%" stopColor="rgba(139, 92, 246, 0.08)" />
            <stop offset="100%" stopColor="rgba(196, 181, 253, 0.62)" />
          </linearGradient>
        </defs>

        <circle cx="70" cy="70" r="62" fill={`url(#${glowId})`} />

        {/* Outer dashed precision ring */}
        <g className={styles.ringReverse}>
          <circle
            cx="70"
            cy="70"
            r="59"
            fill="none"
            stroke={`url(#${ringGradB})`}
            strokeWidth="1"
            strokeDasharray="4 7"
          />
          <circle cx="70" cy="11" r="2.6" className={styles.nodeBright} />
          <circle cx="19" cy="100" r="2" className={styles.nodeSoft} />
        </g>

        {/* Tilted primary orbital path */}
        <g className={styles.ringPrimary}>
          <ellipse
            cx="70"
            cy="70"
            rx="53"
            ry="24"
            transform="rotate(-24 70 70)"
            fill="none"
            stroke={`url(#${ringGradA})`}
            strokeWidth="1.25"
          />
          <circle cx="118" cy="49" r="3" className={styles.nodeAccent} />
          <circle cx="22" cy="91" r="2.1" className={styles.nodeBright} />
        </g>

        {/* Cross orbital arc */}
        <ellipse
          cx="70"
          cy="70"
          rx="48"
          ry="21"
          transform="rotate(32 70 70)"
          fill="none"
          stroke="rgba(167, 139, 250, 0.22)"
          strokeWidth="1"
        />
      </svg>

      <div className={styles.coreShell}>
        <PadhAILogoIcon className={styles.coreMark} />
      </div>
    </div>
  );
}

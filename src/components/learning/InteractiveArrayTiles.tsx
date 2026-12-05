"use client";

import { memo, useState } from "react";
import { BINARY_SEARCH_LESSON } from "@/lib/shared/constants";

interface InteractiveArrayTilesProps {
  mode: "explore" | "execution";
  low?: number | null;
  high?: number | null;
  mid?: number | null;
  foundIndex?: number | null;
  onInsertIndex?: (index: number, value: number) => void;
  disabled?: boolean;
}

export const InteractiveArrayTiles = memo(function InteractiveArrayTiles({
  mode,
  low = 0,
  high = 8,
  mid = null,
  foundIndex = null,
  onInsertIndex,
  disabled = false,
}: InteractiveArrayTilesProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const selectedValue =
    selectedIndex !== null ? BINARY_SEARCH_LESSON.array[selectedIndex] : null;

  return (
    <div className="editorial-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {mode === "execution" ? (
            <>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--accent-mint)] px-3 py-1 font-semibold text-[var(--text-primary)]">
                low = {low ?? "—"}
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--accent-yellow)] px-3 py-1 font-semibold text-[var(--text-primary)]">
                mid = {mid ?? "—"}
              </span>
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--accent-pink)] px-3 py-1 font-semibold text-[var(--text-primary)]">
                high = {high ?? "—"}
              </span>
            </>
          ) : (
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] px-3 py-1 font-medium text-[var(--text-secondary)]">
              Zero-indexed sorted array (0 – 8)
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--cta-bg)] px-3.5 py-1 font-mono text-xs font-bold text-[var(--cta-text)]">
          Target: {BINARY_SEARCH_LESSON.target}
        </span>
      </div>

      {/* Interactive Tile Strip */}
      <ul
        aria-label="Binary search sorted array tiles"
        className="grid grid-cols-3 gap-2.5 sm:grid-cols-9"
      >
        {BINARY_SEARCH_LESSON.array.map((value, index) => {
          const isLow = mode === "execution" && low !== null && index === low;
          const isHigh = mode === "execution" && high !== null && index === high;
          const isMid = mode === "execution" && mid !== null && index === mid;
          const isFound =
            mode === "execution" && foundIndex !== null && index === foundIndex;
          const hasBounds =
            mode === "execution" && low !== null && high !== null;
          const isEliminated =
            hasBounds && (index < (low ?? 0) || index > (high ?? 8));
          const isSelected = mode === "explore" && selectedIndex === index;

          let tileClasses =
            "border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] text-[var(--text-primary)] hover:border-[var(--accent-lavender)] hover:-translate-y-0.5";

          if (mode === "execution") {
            if (isFound) {
              tileClasses =
                "border-[#10B981] bg-[var(--accent-mint)] text-[var(--text-primary)] shadow-md -translate-y-1 ring-2 ring-[#10B981]/50";
            } else if (isEliminated) {
              tileClasses =
                "border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-muted)] opacity-35";
            } else if (isMid) {
              tileClasses =
                "border-[#D97706] bg-[var(--accent-yellow)] text-[var(--text-primary)] shadow-sm -translate-y-0.5";
            } else if (hasBounds) {
              tileClasses =
                "border-[var(--accent-lavender)] bg-[var(--accent-lavender-soft)] text-[var(--text-primary)]";
            }
          } else if (isSelected) {
            tileClasses =
              "border-[var(--accent-lavender-strong)] bg-[var(--accent-lavender-soft)] text-[var(--text-primary)] -translate-y-0.5 shadow-sm";
          }

          return (
            <li key={index} className="flex flex-col items-center">
              {/* Pointer badges in Execution mode */}
              {mode === "execution" ? (
                <div className="mb-1.5 flex min-h-5 flex-wrap items-center justify-center gap-1">
                  {isFound ? (
                    <span className="rounded-full bg-[#10B981] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                      Found
                    </span>
                  ) : null}
                  {isLow ? (
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--accent-mint)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)]">
                      L
                    </span>
                  ) : null}
                  {isMid && !isFound ? (
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--accent-yellow)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)]">
                      M
                    </span>
                  ) : null}
                  {isHigh ? (
                    <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--accent-pink)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)]">
                      H
                    </span>
                  ) : null}
                </div>
              ) : null}

              <button
                type="button"
                disabled={mode === "execution"}
                aria-pressed={mode === "explore" ? isSelected : undefined}
                aria-label={`Index ${index}, value ${value}${
                  isLow ? ", low pointer" : ""
                }${isMid ? ", mid pointer" : ""}${
                  isHigh ? ", high pointer" : ""
                }${isEliminated ? ", eliminated" : ""}${
                  isFound ? ", found target" : ""
                }`}
                onClick={() => {
                  if (mode === "explore") {
                    setSelectedIndex((prev) => (prev === index ? null : index));
                  }
                }}
                className={`flex w-full flex-col items-center justify-center rounded-2xl border px-2 py-3 transition-all duration-200 disabled:cursor-default ${tileClasses}`}
              >
                <span className="font-mono text-[11px] font-medium text-[var(--text-muted)]">
                  idx {index}
                </span>
                <span className="mt-1 font-mono text-lg font-extrabold tabular-nums">
                  {value}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* Footer helper / exploratory inspector */}
      {mode === "explore" ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs">
          <span className="text-[var(--text-muted)]">
            {selectedIndex !== null && selectedValue !== null
              ? `Inspecting index ${selectedIndex} → value ${selectedValue}`
              : "Click any number tile to inspect its zero-based index and value."}
          </span>

          {selectedIndex !== null &&
          selectedValue !== null &&
          onInsertIndex &&
          !disabled ? (
            <button
              type="button"
              onClick={() => onInsertIndex(selectedIndex, selectedValue)}
              className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-lavender)]"
            >
              Insert idx {selectedIndex} ({selectedValue}) →
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full border border-[var(--accent-lavender)] bg-[var(--accent-lavender-soft)]"
            />
            Active range
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#FDE7B0]"
            />
            Midpoint (M)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#CDEBD9]"
            />
            Low (L) / Found
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#F3D5E8]"
            />
            High (H)
          </span>
        </div>
      )}
    </div>
  );
});

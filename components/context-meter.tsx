"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";

export interface ContextSegment {
  label: string;
  tokens: number;
  color: string;
}

export interface ContextMeterProps {
  maxTokens?: number;
  segments?: ContextSegment[];
  model?: string;
  className?: string;
}

const DEFAULT_SEGMENTS: ContextSegment[] = [
  { label: "System", tokens: 8400, color: "var(--series-1)" },
  { label: "Tools", tokens: 24200, color: "#7747ff" },
  { label: "Messages", tokens: 61800, color: "var(--success)" },
  { label: "Output", tokens: 12400, color: "var(--warning)" },
];

export function ContextMeter({
  maxTokens = 200000,
  segments = DEFAULT_SEGMENTS,
  model = "claude-sonnet-4",
  className = "",
}: ContextMeterProps) {
  const reduced = useReducedMotion();
  const [hovered, setHovered] = React.useState<string | null>(null);

  const used = segments.reduce((sum, s) => sum + s.tokens, 0);
  const pct = Math.min(100, Math.round((used / maxTokens) * 100));

  return (
    <div
      className={[
        "surface-card w-full max-w-[400px] rounded-[14px] p-4 text-fg",
        className,
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <span className="text-xs font-medium text-fg-muted">
            Context window
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="text-lg font-semibold tracking-tight tabular-nums">
              {(used / 1000).toFixed(1)}k
            </span>
            <span className="text-xs text-fg-subtle tabular-nums">
              / {(maxTokens / 1000).toFixed(0)}k tokens
            </span>
          </div>
        </div>
        <span className="rounded-md bg-subtle px-2 py-0.5 font-mono text-[11px] text-fg-muted ring-1 ring-border">
          {model} · {pct}%
        </span>
      </div>

      {/* Segmented bar */}
      <div
        className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-track"
        role="img"
        aria-label={`Context window ${pct}% used`}
      >
        {segments.map((seg, i) => {
          const widthPct = (seg.tokens / maxTokens) * 100;
          const isDimmed = hovered !== null && hovered !== seg.label;
          return (
            <motion.div
              key={seg.label}
              initial={reduced ? { width: `${widthPct}%` } : { width: 0 }}
              animate={{
                width: `${widthPct}%`,
                opacity: isDimmed ? 0.35 : 1,
              }}
              transition={{ duration: 0.45, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
              onMouseEnter={() => setHovered(seg.label)}
              onMouseLeave={() => setHovered(null)}
              style={{ backgroundColor: seg.color }}
              className="h-full cursor-pointer transition-opacity first:rounded-l-full last:rounded-r-full"
            />
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {segments.map((seg) => (
          <div
            key={seg.label}
            onMouseEnter={() => setHovered(seg.label)}
            onMouseLeave={() => setHovered(null)}
            className={[
              "flex items-center justify-between rounded-lg px-2 py-1 text-xs transition-colors",
              hovered === seg.label ? "bg-subtle" : "",
            ].join(" ")}
          >
            <span className="flex items-center gap-1.5 text-fg-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              {seg.label}
            </span>
            <span className="font-mono text-[11px] font-medium tabular-nums text-fg">
              {(seg.tokens / 1000).toFixed(1)}k
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

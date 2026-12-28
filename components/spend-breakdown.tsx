"use client";

import { motion, useReducedMotion } from "motion/react";

export interface SpendItem {
  label: string;
  cost: number;
  tokens: string;
  color: string;
}

export interface SpendBreakdownProps {
  title?: string;
  budget?: number;
  items?: SpendItem[];
  className?: string;
}

const DEFAULT_ITEMS: SpendItem[] = [
  { label: "Planning · Claude 4", cost: 0.42, tokens: "42k", color: "var(--series-1)" },
  { label: "Tool calls · Haiku", cost: 0.14, tokens: "118k", color: "#7747ff" },
  { label: "Synthesis · Sonnet", cost: 0.68, tokens: "64k", color: "var(--success)" },
];

export function SpendBreakdown({
  title = "Run spend",
  budget = 2.0,
  items = DEFAULT_ITEMS,
  className = "",
}: SpendBreakdownProps) {
  const reduced = useReducedMotion();
  const total = items.reduce((acc, item) => acc + item.cost, 0);
  const budgetPct = Math.min(100, (total / budget) * 100);

  return (
    <div
      className={[
        "surface-card w-full max-w-[400px] rounded-2xl p-4 text-fg",
        className,
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between">
        <div>
          <span className="text-xs font-medium text-fg-muted">{title}</span>
          <div className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">
            ${total.toFixed(2)}
          </div>
        </div>
        <span className="text-xs text-fg-subtle tabular-nums">
          of ${budget.toFixed(2)} budget ({Math.round(budgetPct)}%)
        </span>
      </div>

      {/* Stacked bar */}
      <div className="mt-3 flex h-3 w-full gap-0.5 overflow-hidden rounded-lg bg-track p-0.5">
        {items.map((item, idx) => (
          <motion.div
            key={item.label}
            initial={reduced ? { flexGrow: item.cost } : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            style={{
              width: `${(item.cost / budget) * 100}%`,
              backgroundColor: item.color,
              transformOrigin: "left",
            }}
            transition={{ duration: 0.45, delay: idx * 0.06, ease: [0.23, 1, 0.32, 1] }}
            className="h-full rounded-[5px]"
          />
        ))}
      </div>

      {/* Rows */}
      <div className="mt-3.5 space-y-2">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-2 text-fg-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
            <span className="flex items-center gap-3 tabular-nums">
              <span className="font-mono text-[11px] text-fg-subtle">
                {item.tokens}
              </span>
              <span className="font-medium text-fg">
                ${item.cost.toFixed(2)}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

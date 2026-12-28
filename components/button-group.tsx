"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Undo2, Redo2, Minus, Plus, GitMerge, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ButtonGroupItem {
  id: string;
  label?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export interface ButtonGroupProps {
  items?: ButtonGroupItem[];
  className?: string;
}

export function ButtonGroup({ items, className }: ButtonGroupProps) {
  const reduced = useReducedMotion();
  const [zoom, setZoom] = React.useState(100);
  const [hovered, setHovered] = React.useState<string | null>(null);
  const [merged, setMerged] = React.useState(false);
  const uid = React.useId();

  if (items && items.length > 0) {
    return (
      <div
        role="group"
        className={cn(
          "inline-flex items-center divide-x divide-border overflow-hidden rounded-[9px] border border-border bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
          className
        )}
      >
        {items.map((item) => (
          <motion.button
            key={item.id}
            type="button"
            disabled={item.disabled}
            aria-label={item.ariaLabel ?? item.label}
            whileTap={reduced || item.disabled ? undefined : { scale: 0.96 }}
            onMouseEnter={() => setHovered(item.id)}
            onMouseLeave={() => setHovered(null)}
            onClick={item.onClick}
            className="relative inline-flex h-9 items-center gap-1.5 px-3 text-[13px] font-medium text-fg transition-colors hover:bg-subtle disabled:opacity-45"
          >
            {hovered === item.id && !item.disabled && (
              <motion.span
                layoutId={`${uid}-bg-hover`}
                transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 34 }}
                className="pointer-events-none absolute inset-0 bg-subtle"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.icon}
              {item.label}
            </span>
          </motion.button>
        ))}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-3", className)}>
      {/* Undo / Redo */}
      <div
        role="group"
        aria-label="History actions"
        className="inline-flex items-center divide-x divide-border overflow-hidden rounded-[9px] border border-border bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
      >
        <motion.button
          type="button"
          whileTap={reduced ? undefined : { scale: 0.95 }}
          className="inline-flex h-9 items-center gap-1.5 px-3 text-[13px] font-medium text-fg transition-colors hover:bg-subtle"
        >
          <Undo2 className="h-3.5 w-3.5 text-fg-muted" />
          Undo
        </motion.button>
        <motion.button
          type="button"
          whileTap={reduced ? undefined : { scale: 0.95 }}
          className="inline-flex h-9 items-center gap-1.5 px-3 text-[13px] font-medium text-fg transition-colors hover:bg-subtle"
        >
          <Redo2 className="h-3.5 w-3.5 text-fg-muted" />
          Redo
        </motion.button>
      </div>

      {/* Zoom stepper with click-to-reset */}
      <div
        role="group"
        aria-label="Zoom level"
        className="inline-flex items-center divide-x divide-border overflow-hidden rounded-[9px] border border-border bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
      >
        <motion.button
          type="button"
          aria-label="Zoom out"
          whileTap={reduced ? undefined : { scale: 0.92 }}
          onClick={() => setZoom((z) => Math.max(50, z - 10))}
          className="inline-flex h-9 w-9 items-center justify-center text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          <Minus className="h-3.5 w-3.5" />
        </motion.button>
        <button
          type="button"
          title="Click to reset zoom"
          onClick={() => setZoom(100)}
          className="inline-flex h-9 min-w-[58px] items-center justify-center px-2.5 font-mono text-[12.5px] font-medium tabular-nums text-fg transition-colors hover:bg-subtle"
        >
          {zoom}%
        </button>
        <motion.button
          type="button"
          aria-label="Zoom in"
          whileTap={reduced ? undefined : { scale: 0.92 }}
          onClick={() => setZoom((z) => Math.min(200, z + 10))}
          className="inline-flex h-9 w-9 items-center justify-center text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          <Plus className="h-3.5 w-3.5" />
        </motion.button>
      </div>

      {/* Split merge action */}
      <div
        role="group"
        aria-label="Merge pull request"
        className="inline-flex items-center divide-x divide-white/15 overflow-hidden rounded-[9px] bg-inverse text-inverse-fg shadow-xs"
      >
        <motion.button
          type="button"
          whileTap={reduced ? undefined : { scale: 0.97 }}
          onClick={() => {
            setMerged(true);
            setTimeout(() => setMerged(false), 1600);
          }}
          className="inline-flex h-9 items-center gap-1.5 px-3.5 text-[13px] font-medium transition-opacity hover:opacity-90"
        >
          <GitMerge className="h-3.5 w-3.5" />
          {merged ? "Merged" : "Merge changes"}
        </motion.button>
        <motion.button
          type="button"
          aria-label="Merge options"
          whileTap={reduced ? undefined : { scale: 0.94 }}
          className="inline-flex h-9 w-8 items-center justify-center transition-opacity hover:opacity-85"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.button>
      </div>
    </div>
  );
}

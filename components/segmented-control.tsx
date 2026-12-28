"use client";

import * as React from "react";
import { motion } from "motion/react";

export interface SegmentedOption {
  id: string;
  label: string;
}

export interface SegmentedControlProps {
  options?: SegmentedOption[];
  value?: string;
  onChange?: (id: string) => void;
  className?: string;
}

const DEFAULT_OPTIONS: SegmentedOption[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export function SegmentedControl({
  options = DEFAULT_OPTIONS,
  value,
  onChange,
  className = "",
}: SegmentedControlProps) {
  const [internal, setInternal] = React.useState(options[0].id);
  const active = value ?? internal;
  const uid = React.useId();

  return (
    <div
      role="radiogroup"
      className={[
        "inline-flex items-center rounded-[10px] bg-subtle p-1 ring-1 ring-border",
        className,
      ].join(" ")}
    >
      {options.map((opt) => {
        const isSelected = opt.id === active;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => {
              setInternal(opt.id);
              onChange?.(opt.id);
            }}
            className={[
              "relative h-7 rounded-[7px] px-3 text-xs font-medium transition-colors cursor-pointer",
              isSelected ? "text-fg" : "text-fg-muted hover:text-fg",
            ].join(" ")}
          >
            {isSelected && (
              <motion.span
                layoutId={`seg-${uid}`}
                transition={{ type: "spring", stiffness: 520, damping: 36 }}
                className="absolute inset-0 rounded-[7px] bg-surface shadow-xs ring-1 ring-border/60"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

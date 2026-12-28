"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ArrowButtonProps {
  label?: string;
  onClick?: () => void;
  className?: string;
}

export function ArrowButton({
  label = "See how it works",
  onClick,
  className,
}: ArrowButtonProps) {
  const reduced = useReducedMotion();
  const [hovered, setHovered] = React.useState(false);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      whileTap={reduced ? undefined : { scale: 0.97 }}
      className={cn(
        "group relative isolate inline-flex h-11 items-center gap-3 overflow-hidden rounded-[10px] border border-border bg-inverse pl-4 pr-1.5 text-[13.5px] font-medium text-inverse-fg shadow-[0_2px_10px_-4px_rgb(0_0_0/0.28)] outline-none focus-visible:ring-2 focus-visible:ring-select",
        className
      )}
    >
      {/* Expanding light flood from trailing arrow badge */}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{
          width: hovered ? "calc(100% - 8px)" : 32,
        }}
        transition={
          reduced
            ? { duration: 0.1 }
            : { type: "spring", stiffness: 360, damping: 30, mass: 0.85 }
        }
        className="pointer-events-none absolute top-1 right-1 bottom-1 -z-10 rounded-[7px] bg-surface"
      />

      {/* Contrast-flipping label */}
      <span
        className={cn(
          "relative z-10 transition-colors duration-200",
          hovered ? "text-fg" : "text-inverse-fg"
        )}
      >
        {label}
      </span>

      {/* Trailing arrow icon */}
      <motion.span
        animate={{ x: hovered && !reduced ? 2 : 0 }}
        transition={{ type: "spring", stiffness: 460, damping: 26 }}
        className="relative z-10 flex h-8 w-8 items-center justify-center rounded-[7px] text-fg"
      >
        <ArrowRight className="h-4 w-4" />
      </motion.span>
    </motion.button>
  );
}

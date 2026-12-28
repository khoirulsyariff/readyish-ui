"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Bold, Italic, Underline, Pin, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ToggleButtonProps {
  label?: string;
  icon?: React.ReactNode;
  pressed?: boolean;
  defaultPressed?: boolean;
  disabled?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  className?: string;
}

export function ToggleButton({
  label,
  icon,
  pressed: controlledPressed,
  defaultPressed = false,
  disabled = false,
  onPressedChange,
  className,
}: ToggleButtonProps) {
  const reduced = useReducedMotion();
  const [internal, setInternal] = React.useState(defaultPressed);
  const active = controlledPressed ?? internal;

  const toggle = () => {
    if (disabled) return;
    const next = !active;
    if (controlledPressed === undefined) setInternal(next);
    onPressedChange?.(next);
  };

  if (label || icon) {
    return (
      <motion.button
        type="button"
        disabled={disabled}
        aria-pressed={active}
        onClick={toggle}
        whileHover={reduced || disabled ? undefined : { y: -0.5 }}
        whileTap={reduced || disabled ? undefined : { scale: 0.95, y: 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-select disabled:opacity-45",
          active
            ? "border-fg/25 bg-inverse text-inverse-fg shadow-xs"
            : "border-border bg-surface text-fg-muted hover:bg-raised hover:text-fg",
          className
        )}
      >
        {icon}
        {label && <span>{label}</span>}
      </motion.button>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-2", className)}>
      <ToggleButton defaultPressed icon={<Bold className="h-3.5 w-3.5" />} label="Bold" />
      <ToggleButton icon={<Italic className="h-3.5 w-3.5" />} label="Italic" />
      <ToggleButton icon={<Underline className="h-3.5 w-3.5" />} label="Underline" />
      <ToggleButton defaultPressed icon={<Pin className="h-3.5 w-3.5" />} label="Pin" />
      <ToggleButton disabled icon={<Lock className="h-3.5 w-3.5" />} label="Locked" />
    </div>
  );
}

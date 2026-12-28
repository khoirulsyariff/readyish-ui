"use client";

import * as React from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SoundToggleProps {
  defaultEnabled?: boolean;
  onChange?: (enabled: boolean) => void;
  showBars?: boolean;
  className?: string;
}

function playSoftTick(ctxRef: React.MutableRefObject<AudioContext | null>, freq = 520) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.055);
  } catch {
    // Ignore audio context restrictions
  }
}

export function SoundToggle({
  defaultEnabled = false,
  onChange,
  showBars = true,
  className,
}: SoundToggleProps) {
  const reduced = useReducedMotion();
  const [enabled, setEnabled] = React.useState(defaultEnabled);
  const [activeBar, setActiveBar] = React.useState<number | null>(null);
  const ctxRef = React.useRef<AudioContext | null>(null);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    if (next) playSoftTick(ctxRef, 640);
    onChange?.(next);
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-3 rounded-[10px] border border-border bg-surface p-2.5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
        className
      )}
    >
      <motion.button
        type="button"
        aria-pressed={enabled}
        aria-label={enabled ? "Mute interface sounds" : "Enable interface sounds"}
        whileHover={reduced ? undefined : { scale: 1.05 }}
        whileTap={reduced ? undefined : { scale: 0.92 }}
        onClick={toggle}
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-select",
          enabled
            ? "border-fg/25 bg-inverse text-inverse-fg"
            : "border-border bg-raised text-fg-muted hover:bg-subtle hover:text-fg"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={enabled ? "on" : "off"}
            initial={reduced ? false : { scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { scale: 0.65, opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            {enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </motion.span>
        </AnimatePresence>
      </motion.button>

      {showBars && (
        <div
          className="flex h-10 items-center gap-[3px] px-1"
          onMouseLeave={() => setActiveBar(null)}
          aria-label="Hover bars to test sound ticks"
        >
          {Array.from({ length: 18 }, (_, i) => {
            const dist = activeBar === null ? 99 : Math.abs(activeBar - i);
            const tall = dist === 0 ? 34 : dist === 1 ? 26 : dist === 2 ? 20 : 14;
            return (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => {
                  setActiveBar(i);
                  if (enabled) playSoftTick(ctxRef, 360 + i * 28);
                }}
                onClick={() => {
                  setActiveBar(i);
                  if (enabled) playSoftTick(ctxRef, 360 + i * 28);
                }}
                className="flex h-10 w-2 items-center justify-center"
              >
                <span
                  style={{ height: tall }}
                  className={cn(
                    "w-[3px] rounded-full transition-all",
                    dist === 0
                      ? "bg-fg duration-75"
                      : dist <= 2
                        ? "bg-fg/55 duration-150"
                        : "bg-border duration-300"
                  )}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { ChevronDown, CircleAlert } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

export interface ThinkingStep {
  id: string;
  label: string;
  /** A longer note under the label. */
  detail?: React.ReactNode;
  /** Short names of what it looked at, such as sites or files. They pop in one by one. */
  sources?: string[];
  /** Defaults to "done", or "active" for the last step while thinking. */
  status?: "active" | "done" | "error";
}

export interface ThinkingStateProps {
  /** Whether the assistant is still thinking. */
  active: boolean;
  /** What it did so far, oldest first. Without steps there is nothing to unfold. */
  steps?: ThinkingStep[];
  /** How long it took in seconds. Without it, the component counts while active. */
  seconds?: number;
  /** The line shown while thinking. Defaults to the current step, or "Thinking" when the steps are open. */
  label?: string;
  /** The line shown when it is done. Defaults to "Thought for 8 s". */
  doneLabel?: string;
  /** Whether the steps are visible, when you control it. */
  open?: boolean;
  /** Whether the steps start visible. */
  defaultOpen?: boolean;
  /** Called when the steps open or fold. */
  onOpenChange?: (open: boolean) => void;
  /** Extra classes for the outer element. */
  className?: string;
}

/** Keeps its own value unless the parent passes one. */
function useValue<T>(controlled: T | undefined, initial: T, onChange?: (value: T) => void) {
  const [own, setOwn] = React.useState(initial);
  const value = controlled === undefined ? own : controlled;
  const setValue = (next: T) => {
    if (controlled === undefined) setOwn(next);
    onChange?.(next);
  };
  return [value, setValue] as const;
}

const formatSeconds = (total: number) => {
  const whole = Math.max(0, Math.round(total));
  if (whole < 60) return `${whole} s`;
  return whole % 60 ? `${Math.floor(whole / 60)} min ${whole % 60} s` : `${whole / 60} min`;
};

function useElapsed(active: boolean) {
  const [elapsed, setElapsed] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!active) return;
    const start = performance.now();
    const tick = () => setElapsed(Math.floor((performance.now() - start) / 1000));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      setElapsed(Math.max(1, Math.round((performance.now() - start) / 1000)));
    };
  }, [active]);
  return elapsed;
}

const KEYFRAMES = `
@keyframes readyish-sheen { from { background-position: 100% 0 } to { background-position: -100% 0 } }
@keyframes readyish-dot { 0%, 100% { opacity: 0.18; scale: 0.7 } 40% { opacity: 1; scale: 1 } }`;
/* When each of the nine dots lights up. Together they draw a turning pattern. */
const DOT_STEPS = [0, 1, 2, 7, 4, 3, 6, 5, 4];

/** A check mark that draws itself. */
function DrawnCheck({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path
        d="M3.5 8.6 6.7 11.6 12.5 4.9"
        pathLength={1}
        className="[stroke-dasharray:1] motion-safe:transition-[stroke-dashoffset] motion-safe:delay-100 motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:[stroke-dashoffset:1]"
      />
    </svg>
  );
}

/** Nine dots that light up in turn, and turn into a check mark at the end. */
function ThinkingMark({ active }: { active: boolean }) {
  return (
    <span aria-hidden="true" className="relative flex size-4 shrink-0 items-center justify-center">
      <span className={`grid grid-cols-3 gap-[2px] motion-safe:transition-[opacity,scale,rotate] motion-safe:duration-300 ${active ? "" : "rotate-45 scale-50 opacity-0"}`}>
        {DOT_STEPS.map((step, index) => (
          <span
            key={index}
            style={{ animationDelay: `${step * 150 - 1200}ms`, animationPlayState: active ? "running" : "paused" }}
            className="size-[3px] rounded-full bg-select motion-safe:animate-[readyish-dot_1.2s_ease-in-out_infinite]"
          />
        ))}
      </span>
      {!active && <DrawnCheck className="absolute size-4 text-success-text" />}
    </span>
  );
}

export function ThinkingState({
  active,
  steps = [],
  seconds,
  label,
  doneLabel,
  open,
  defaultOpen = false,
  onOpenChange,
  className = "",
}: ThinkingStateProps) {
  const [shown, setShown] = useValue(open, defaultOpen, onOpenChange);
  const counted = useElapsed(active && seconds === undefined);
  const elapsed = seconds ?? counted;
  const listId = React.useId();
  const expandable = steps.length > 0;

  const current = steps.findLast((step) => step.status === "active") ?? steps[steps.length - 1];
  const done = doneLabel ?? (elapsed === null ? "Finished thinking" : `Thought for ${formatSeconds(elapsed)}`);
  const announcement = active ? (label ?? current?.label ?? "Thinking") : done;
  /* With the steps open, the current one is already visible below. */
  const headline = active && !label && shown && expandable ? "Thinking" : announcement;

  const line = (
    <>
      <style href="readyish-sheen" precedence="default">
        {KEYFRAMES}
      </style>
      <ThinkingMark active={active} />
      <span className="relative flex min-w-0 overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={headline}
            initial={{ y: 12, opacity: 0, filter: "blur(3px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -12, opacity: 0, filter: "blur(3px)" }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="min-w-0 truncate"
          >
            <span
              className={
                active
                  ? "motion-safe:animate-[readyish-sheen_2.2s_linear_infinite] motion-safe:bg-[linear-gradient(90deg,var(--fg-subtle)_40%,var(--fg)_50%,var(--fg-subtle)_60%)] motion-safe:bg-[length:200%_100%] motion-safe:bg-clip-text motion-safe:text-transparent"
                  : ""
              }
            >
              {headline}
            </span>
          </motion.span>
        </AnimatePresence>
      </span>
      {active && elapsed !== null && (
        <span aria-hidden="true" className="shrink-0 text-[12px] tabular-nums text-fg-subtle">
          {formatSeconds(elapsed)}
        </span>
      )}
      {expandable && (
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-fg-subtle motion-safe:transition-transform motion-safe:duration-200 ${shown ? "rotate-180" : ""}`}
        />
      )}
    </>
  );
  const lineClass = "flex h-8 max-w-full items-center gap-2 rounded-[10px] text-left text-[14px] font-medium text-fg-muted";

  return (
    <MotionConfig reducedMotion="user">
    <div className={`w-full min-w-0 text-left text-fg ${className}`}>
      <span role="status" className="sr-only">
        {announcement}
      </span>
      {expandable ? (
        <button
          type="button"
          aria-expanded={shown}
          aria-controls={listId}
          onClick={() => setShown(!shown)}
          className={`${lineClass} -mx-2 max-w-[calc(100%+16px)] cursor-pointer px-2 outline-none transition-colors hover:bg-subtle hover:text-fg focus-visible:ring-2 focus-visible:ring-select`}
        >
          {line}
        </button>
      ) : (
        <div aria-hidden="true" className={lineClass}>
          {line}
        </div>
      )}

      {expandable && (
        <div
          id={listId}
          inert={!shown}
          className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${shown ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
        >
          <ol className="min-h-0 overflow-hidden">
            {steps.map((step, index) => {
              const last = index === steps.length - 1;
              const status = step.status ?? (active && last ? "active" : "done");
              return (
                <li
                  key={step.id}
                  className="relative flex gap-2.5 pb-3 first:pt-2 last:pb-1 motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:starting:translate-y-1 motion-safe:starting:opacity-0"
                >
                  {!last && <span aria-hidden="true" className="absolute bottom-0 left-[7.5px] top-6 w-px origin-top rounded-full bg-track-strong in-first:top-8 motion-safe:transition-[scale] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:starting:scale-y-0" />}
                  <span className="relative mt-0.5 flex size-4 shrink-0 items-center justify-center">
                    {status === "active" ? (
                      <>
                        <span aria-hidden="true" className="absolute size-3 rounded-full bg-select/25 motion-safe:animate-ping" />
                        <span aria-hidden="true" className="size-2 rounded-full bg-select" />
                      </>
                    ) : status === "error" ? (
                      <CircleAlert aria-hidden="true" className="size-4 text-danger-text" />
                    ) : (
                      <DrawnCheck className="size-4 text-success-text" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[13px] leading-5 ${status === "active" ? "font-medium text-fg" : "text-fg-muted"}`}>
                      {step.label}
                      {status !== "done" && (
                        <span className="sr-only">{status === "active" ? ", in progress" : ", failed"}</span>
                      )}
                    </p>
                    {step.detail && (
                      <div className="mt-0.5 text-[12.5px] leading-[18px] text-fg-subtle [overflow-wrap:anywhere]">{step.detail}</div>
                    )}
                    {step.sources && step.sources.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-1">
                        {/* AnimatePresence keeps the start of the animation, also inside a page that turns first animations off. */}
                        <AnimatePresence>
                        {step.sources.map((source, place) => (
                          <motion.li
                            key={source}
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ type: "spring", stiffness: 520, damping: 26, delay: 0.15 + place * 0.09 }}
                            className="flex h-6 max-w-full items-center gap-1.5 rounded-full bg-subtle pl-1 pr-2 text-[12px] text-fg-muted"
                          >
                            <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold uppercase">
                              {source[0]}
                            </span>
                            <span className="truncate">{source}</span>
                          </motion.li>
                        ))}
                        </AnimatePresence>
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
    </MotionConfig>
  );
}

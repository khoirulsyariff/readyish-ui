"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronRight, Loader2, Terminal, AlertCircle } from "lucide-react";

export type ToolCallStatus = "running" | "success" | "error";

export interface ToolCallProps {
  name: string;
  summary?: string;
  status?: ToolCallStatus;
  duration?: string;
  input?: Record<string, unknown>;
  output?: string;
  defaultOpen?: boolean;
  className?: string;
}

export function ToolCall({
  name,
  summary,
  status = "success",
  duration = "142 ms",
  input,
  output,
  defaultOpen = false,
  className = "",
}: ToolCallProps) {
  const reduced = useReducedMotion();
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <div
      className={[
        "surface-card w-full max-w-[440px] overflow-hidden rounded-xl text-fg",
        className,
      ].join(" ")}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-subtle/60 cursor-pointer"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={[
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg",
              status === "running"
                ? "bg-select-soft text-select-text"
                : status === "error"
                ? "bg-danger-soft text-danger-text"
                : "bg-success-soft text-success-text",
            ].join(" ")}
          >
            {status === "running" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : status === "error" ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <Terminal className="h-3 w-3 text-fg-subtle" />
              <span className="truncate font-mono text-xs font-medium text-fg">
                {name}
              </span>
            </span>
            {summary && (
              <span className="block truncate text-[11.5px] text-fg-muted">
                {summary}
              </span>
            )}
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-[11px] text-fg-subtle">{duration}</span>
          <ChevronRight
            className={[
              "h-3.5 w-3.5 text-fg-subtle transition-transform duration-200",
              open ? "rotate-90" : "",
            ].join(" ")}
          />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden border-t border-border/70 bg-subtle/60"
          >
            <div className="space-y-2.5 p-3 font-mono text-[11.5px]">
              {input && (
                <div>
                  <div className="mb-1 text-[10px] font-sans font-semibold uppercase tracking-wider text-fg-subtle">
                    Arguments
                  </div>
                  <pre className="overflow-x-auto rounded-lg bg-surface p-2 text-fg-muted ring-1 ring-border">
                    {JSON.stringify(input, null, 2)}
                  </pre>
                </div>
              )}
              {output && (
                <div>
                  <div className="mb-1 text-[10px] font-sans font-semibold uppercase tracking-wider text-fg-subtle">
                    Result
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-surface p-2 text-fg ring-1 ring-border">
                    {output}
                  </pre>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

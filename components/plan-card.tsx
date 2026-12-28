"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Sparkles,
  Check,
  Loader2,
  FileText,
  Database,
  Mail,
  MessageSquare,
  Globe,
  RotateCcw,
} from "lucide-react";

export type PlanStatus = "drafting" | "ready" | "running" | "done";

export interface PlanStep {
  id: string;
  label: string;
  detail?: string;
  icon?: "doc" | "db" | "mail" | "chat" | "web";
}

export interface PlanCardProps {
  title: string;
  steps: PlanStep[];
  sourcesCount?: number;
  eta?: string;
  note?: string;
  status?: PlanStatus;
  defaultStatus?: PlanStatus;
  activeStep?: number;
  runLabel?: string;
  onRun?: () => void;
  onEdit?: () => void;
  className?: string;
}

const STEP_ICONS = {
  doc: FileText,
  db: Database,
  mail: Mail,
  chat: MessageSquare,
  web: Globe,
};

export function PlanCard({
  title,
  steps,
  sourcesCount = 8,
  eta = "~10 min",
  note = "Uses about 30 credits",
  status: controlledStatus,
  defaultStatus = "ready",
  activeStep: controlledActiveStep,
  runLabel = "Start plan",
  onRun,
  onEdit,
  className = "",
}: PlanCardProps) {
  const reduced = useReducedMotion();
  const [internalStatus, setInternalStatus] =
    React.useState<PlanStatus>(defaultStatus);
  const [internalStep, setInternalStep] = React.useState<number>(-1);

  const status = controlledStatus ?? internalStatus;
  const activeStep = controlledActiveStep ?? internalStep;

  React.useEffect(() => {
    if (controlledStatus !== undefined) return;
    if (internalStatus !== "running") return;

    const timer = setInterval(() => {
      setInternalStep((prev) => {
        if (prev + 1 >= steps.length) {
          setInternalStatus("done");
          return steps.length;
        }
        return prev + 1;
      });
    }, 900);

    return () => clearInterval(timer);
  }, [internalStatus, controlledStatus, steps.length]);

  const handleRun = () => {
    if (controlledStatus === undefined) {
      setInternalStatus("running");
      setInternalStep(0);
    }
    onRun?.();
  };

  const handleReset = () => {
    if (controlledStatus === undefined) {
      setInternalStatus("ready");
      setInternalStep(-1);
    }
  };

  return (
    <section
      aria-label={title}
      className={[
        "surface-card w-full max-w-[440px] overflow-hidden rounded-2xl text-fg",
        className,
      ].join(" ")}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-select-soft text-select-text">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <h3 className="truncate text-[13.5px] font-semibold tracking-tight">
            {title}
          </h3>
        </div>
        <span className="shrink-0 rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium text-fg-muted ring-1 ring-border">
          {sourcesCount} sources
        </span>
      </div>

      {/* Steps */}
      <div className="px-3 py-2.5">
        <div className="mb-1.5 flex items-center justify-between px-1.5 text-[11px] font-medium text-fg-subtle">
          <span>Plan · {steps.length} steps</span>
          {status === "running" && (
            <span className="shiny-text font-medium">Running step {Math.min(activeStep + 1, steps.length)}...</span>
          )}
          {status === "done" && (
            <span className="text-success-text">Completed</span>
          )}
        </div>

        <ol className="space-y-1">
          {steps.map((step, idx) => {
            const Icon = STEP_ICONS[step.icon ?? "doc"];
            const isDone = status === "done" || (status === "running" && idx < activeStep);
            const isActive = status === "running" && idx === activeStep;

            return (
              <motion.li
                key={step.id}
                initial={reduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.2 }}
                className={[
                  "relative flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs transition-colors",
                  isActive
                    ? "bg-select-soft text-fg ring-1 ring-select/25"
                    : "text-fg-muted",
                ].join(" ")}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={[
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-medium",
                      isDone
                        ? "bg-success-soft text-success-text"
                        : isActive
                        ? "bg-select text-white"
                        : "bg-subtle text-fg-subtle ring-1 ring-border",
                    ].join(" ")}
                  >
                    {isDone ? (
                      <Check className="h-3 w-3" />
                    ) : isActive ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <Icon className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                  <span
                    className={[
                      "truncate",
                      isActive || isDone ? "font-medium text-fg" : "",
                    ].join(" ")}
                  >
                    {step.label}
                  </span>
                </span>
                {step.detail && (
                  <span className="shrink-0 font-mono text-[11px] text-fg-subtle">
                    {step.detail}
                  </span>
                )}
              </motion.li>
            );
          })}
        </ol>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-border/80 bg-subtle/50 px-4 py-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold tracking-tight text-fg">
            {eta}
          </div>
          <div className="truncate text-[11px] text-fg-subtle">{note}</div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {status === "done" ? (
            <button
              type="button"
              onClick={handleReset}
              className="btn-secondary-readyish inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Replay
            </button>
          ) : (
            <>
              {onEdit && (
                <button
                  type="button"
                  disabled={status === "running" || status === "drafting"}
                  onClick={onEdit}
                  className="btn-secondary-readyish h-8 rounded-lg px-3 text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  Edit plan
                </button>
              )}
              <button
                type="button"
                disabled={status === "running" || status === "drafting"}
                onClick={handleRun}
                className="btn-primary-readyish h-8 rounded-lg px-3.5 text-xs font-medium transition-transform active:scale-[0.97] disabled:opacity-60 cursor-pointer"
              >
                {status === "running" ? "Running..." : runLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

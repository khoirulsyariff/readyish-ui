"use client";

import * as React from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";

export type FeedbackRating = "up" | "down";

export interface FeedbackDetails {
  rating: FeedbackRating;
  reasons: string[];
  comment: string;
}

export interface FeedbackProps {
  /** The rating, when you control it. Null means no rating yet. */
  value?: FeedbackRating | null;
  /** The rating it starts with. */
  defaultValue?: FeedbackRating | null;
  /** Called as soon as someone presses a thumb, with null when they take it back. */
  onValueChange?: (value: FeedbackRating | null) => void;
  /** Called with the details from the form. Return a promise to show progress and errors. */
  onSubmit?: (details: FeedbackDetails) => void | Promise<unknown>;
  /** Reasons to pick from after a thumbs down. */
  reasons?: string[];
  /** Text shown in the empty comment field. */
  placeholder?: string;
  /** Turns it off. */
  disabled?: boolean;
  /** Extra classes for the outer element. */
  className?: string;
}

const DEFAULT_REASONS = ["Not correct", "Out of date", "Missed the question", "Too long"];
const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-select";

const KEYFRAMES = `
@keyframes feedback-spark { 0% { transform: rotate(var(--turn)) translateY(-7px) scaleY(0.3); opacity: 1 } 60% { opacity: 1 } 100% { transform: rotate(var(--turn)) translateY(-17px) scaleY(1); opacity: 0 } }
@keyframes feedback-nod { 0%, 100% { rotate: 0deg } 25% { rotate: 14deg } 55% { rotate: -8deg } 80% { rotate: 4deg } }
@keyframes feedback-hop { 0%, 100% { translate: 0 0 } 35% { translate: 0 -5px } 70% { translate: 0 1px } }`;
const SPARKS = 8;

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

export function Feedback({
  value,
  defaultValue = null,
  onValueChange,
  onSubmit,
  reasons = DEFAULT_REASONS,
  placeholder = "What should it have said?",
  disabled = false,
  className = "",
}: FeedbackProps) {
  const [rating, setRating] = useValue<FeedbackRating | null>(value, defaultValue, onValueChange);
  const [formOpen, setFormOpen] = React.useState(false);
  const [picked, setPicked] = React.useState<string[]>([]);
  const [comment, setComment] = React.useState("");
  const [phase, setPhase] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");
  const downRef = React.useRef<HTMLButtonElement>(null);
  const refocusRef = React.useRef(false);
  const formId = React.useId();

  /* The thumbs are off while sending, so focus returns once they are back on. */
  React.useLayoutEffect(() => {
    if (formOpen || phase === "sending" || !refocusRef.current) return;
    refocusRef.current = false;
    downRef.current?.focus();
  }, [formOpen, phase]);

  const rate = (next: FeedbackRating) => {
    const result = rating === next ? null : next;
    setRating(result);
    setPhase(result === "up" ? "sent" : "idle");
    setFormOpen(result === "down" && Boolean(onSubmit));
  };

  const closeForm = () => {
    refocusRef.current = true;
    setFormOpen(false);
  };

  const submit = async () => {
    setPhase("sending");
    try {
      await onSubmit?.({ rating: "down", reasons: picked, comment: comment.trim() });
      setPhase("sent");
      setPicked([]);
      setComment("");
      closeForm();
    } catch {
      setPhase("failed");
    }
  };

  const thumb = (kind: FeedbackRating) => {
    const on = rating === kind;
    const Icon = kind === "up" ? ThumbsUp : ThumbsDown;
    return (
      <button
        ref={kind === "down" ? downRef : undefined}
        type="button"
        aria-label={kind === "up" ? "Good answer" : "Bad answer"}
        title={kind === "up" ? "Good answer" : "Bad answer"}
        aria-pressed={on}
        aria-expanded={kind === "down" && onSubmit ? formOpen : undefined}
        aria-controls={kind === "down" && onSubmit ? formId : undefined}
        disabled={disabled || phase === "sending"}
        onClick={() => rate(kind)}
        className={[
          "relative flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50",
          on ? "text-fg" : "text-fg-muted hover:text-fg",
          FOCUS_RING,
        ].join(" ")}
      >
        {/* Small lines fly out of a thumbs up. */}
        {on && kind === "up" && (
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 motion-reduce:hidden">
            {Array.from({ length: SPARKS }, (_, index) => (
              <span
                key={index}
                style={{ "--turn": `${(index * 360) / SPARKS}deg`, animation: "feedback-spark 520ms cubic-bezier(0.22,1,0.36,1) both" } as React.CSSProperties}
                className="absolute -left-px -top-[3px] h-[6px] w-[2px] rounded-full bg-select"
              />
            ))}
          </span>
        )}
        {/* An outline that fills from the bottom. */}
        <span
          key={on ? "on" : "off"}
          style={on ? { animation: `${kind === "up" ? "feedback-hop" : "feedback-nod"} 480ms cubic-bezier(0.22,1,0.36,1)` } : undefined}
          className={`relative flex motion-reduce:!animate-none ${on ? (kind === "up" ? "text-select-text" : "text-fg") : ""}`}
        >
          <Icon aria-hidden="true" className="size-4" />
          {on && (
            <Icon
              aria-hidden="true"
              className="absolute inset-0 size-4 fill-current [clip-path:inset(0_0_0_0)] motion-safe:transition-[clip-path] motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:[clip-path:inset(100%_0_0_0)]"
            />
          )}
        </span>
      </button>
    );
  };

  return (
    <div className={`min-w-0 text-left text-fg ${className}`}>
      <style href="readyish-feedback" precedence="default">
        {KEYFRAMES}
      </style>
      <div role="group" aria-label="Rate this answer" className="flex items-center">
        {thumb("up")}
        {thumb("down")}
        <span role="status" className="ml-1.5 flex items-center gap-1 text-[13px] text-fg-muted">
          {phase === "sent" && (
            <span className="flex items-center gap-1 motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:starting:-translate-x-1 motion-safe:starting:opacity-0">
              <DrawnCheck className="size-4 text-success-text" />
              Thanks for telling us
            </span>
          )}
        </span>
      </div>

      {onSubmit && (
        <div
          id={formId}
          inert={!formOpen}
          className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${formOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
        >
          <div className="min-h-0 overflow-hidden">
            <form
              aria-label="Tell us what went wrong"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
              onKeyDown={(event) => {
                if (event.key !== "Escape" || phase === "sending") return;
                event.stopPropagation();
                closeForm();
              }}
              className="mt-2 w-[340px] max-w-full rounded-[20px] border border-border bg-surface p-4"
            >
              <p className="text-[14px] font-medium">What went wrong?</p>
              {reasons.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {reasons.map((reason) => {
                    const on = picked.includes(reason);
                    return (
                      <button
                        key={reason}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPicked(on ? picked.filter((item) => item !== reason) : [...picked, reason])}
                        className={[
                          "flex h-8 cursor-pointer items-center rounded-full px-3 text-[13px] transition-[background-color,color,box-shadow,scale] motion-safe:active:scale-95",
                          on
                            ? "bg-select-soft text-select-text shadow-[inset_0_0_0_1px_var(--select)]"
                            : "text-fg-muted shadow-[inset_0_0_0_1px_var(--border)] hover:bg-subtle hover:text-fg",
                          FOCUS_RING,
                        ].join(" ")}
                      >
                        {/* The check makes room for itself. */}
                        <span aria-hidden="true" className={`flex overflow-hidden motion-safe:transition-[width,margin] motion-safe:duration-200 ${on ? "mr-1 w-3.5" : "w-0"}`}>
                          {on && <DrawnCheck className="size-3.5 shrink-0" />}
                        </span>
                        {reason}
                      </button>
                    );
                  })}
                </div>
              )}
              <textarea
                aria-label="Comment"
                rows={2}
                value={comment}
                placeholder={placeholder}
                onChange={(event) => setComment(event.target.value)}
                className="mt-3 block w-full resize-none rounded-[12px] bg-subtle px-3 py-2 text-[14px] leading-5 text-fg outline-none placeholder:text-fg-subtle focus-visible:ring-2 focus-visible:ring-select/50"
              />
              {phase === "failed" && (
                <p role="alert" className="mt-2 text-[13px] text-danger-text">
                  It was not sent. Check your connection and try again.
                </p>
              )}
              <div className="mt-3 flex justify-end gap-1.5">
                <button
                  type="button"
                  disabled={phase === "sending"}
                  onClick={closeForm}
                  className={`h-9 cursor-pointer rounded-full px-3.5 text-[13px] font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg disabled:pointer-events-none ${FOCUS_RING}`}
                >
                  Skip
                </button>
                <button
                  type="submit"
                  disabled={phase === "sending" || (!picked.length && !comment.trim())}
                  className={`h-9 cursor-pointer rounded-full bg-[image:var(--grad-primary)] px-3.5 text-[13px] font-medium text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)] transition-opacity disabled:cursor-default disabled:opacity-40 ${FOCUS_RING}`}
                >
                  <span className="flex items-center">
                    <span aria-hidden="true" className={`flex overflow-hidden motion-safe:transition-[width,margin] motion-safe:duration-200 ${phase === "sending" ? "mr-1.5 w-3.5" : "w-0"}`}>
                      <span className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                    </span>
                    {phase === "sending" ? "Sending" : "Send"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

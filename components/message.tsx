"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, CircleAlert, Copy, Pencil, RotateCcw } from "lucide-react";

export interface MessageProps {
  /** Who wrote it. Your messages sit in a bubble on the right, answers run the full width. */
  from: "user" | "assistant";
  /** The plain text. Copy and edit use it, and it is shown when there are no children. */
  text: string;
  /** Formatted content in place of the plain text, such as rendered Markdown. */
  children?: React.ReactNode;
  /** Set it while the answer is still arriving. */
  streaming?: boolean;
  /** What went wrong, when the answer failed. */
  error?: string;
  /** The name of the writer. */
  name?: string;
  /** An icon or picture beside an answer. */
  avatar?: React.ReactNode;
  /** A short time, such as "09:41". */
  time?: string;
  /** Adds a retry button. */
  onRetry?: () => void;
  /** Adds an edit button. Called with the new text. */
  onEdit?: (text: string) => void;
  /** Which version of the answer is shown, from 1, and how many there are. */
  version?: { current: number; total: number };
  /** Adds arrows to go through the versions. */
  onVersionChange?: (version: number) => void;
  /** Extra buttons after the built-in ones, such as Feedback. */
  actions?: React.ReactNode;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const ICON_BUTTON = `flex size-8 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-muted hover:text-fg ${FOCUS_RING}`;

/** Rolls each digit to its new value. Screen readers get the plain text. */
function RollingText({ text }: { text: string }) {
  return (
    <span className="inline-flex tabular-nums">
      <span className="sr-only">{text}</span>
      {[...text].map((char, index) => {
        /* Counted from the end, so a digit keeps its place when the number grows. */
        const place = text.length - index;
        if (!/\d/.test(char)) {
          return (
            <span key={`${place}-${char}`} aria-hidden="true" className="select-none whitespace-pre">
              {char}
            </span>
          );
        }
        return (
          <span key={place} aria-hidden="true" className="relative select-none overflow-hidden">
            <span className="invisible">0</span>
            <span
              style={{ transform: `translateY(${Number(char) * -10}%)` }}
              className="absolute inset-x-0 top-0 flex flex-col text-center motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              {Array.from({ length: 10 }, (_, digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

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

/** Lets every word fade in as it arrives. Afterwards the text is one plain piece again. */
function ArrivingText({ text }: { text: string }) {
  return text.split(/(?<=\s)/).map((word, index) => (
    <span
      key={index}
      className="motion-safe:transition-[opacity,filter] motion-safe:duration-500 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:blur-[3px]"
    >
      {word}
    </span>
  ));
}

function CopyAction({ text }: { text: string }) {
  const [result, setResult] = React.useState<"copied" | "failed" | null>(null);

  React.useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 1800);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };

  const Icon = result === "failed" ? CircleAlert : Copy;
  return (
    <>
      <button type="button" aria-label="Copy" title="Copy" onClick={copy} className={ICON_BUTTON}>
        {result === "copied" ? (
          <DrawnCheck className="size-4 text-success-text" />
        ) : (
          <Icon
            key={result}
            aria-hidden="true"
            className={`size-4 motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:starting:scale-50 motion-safe:starting:opacity-0 ${result === "failed" ? "text-danger-text" : ""}`}
          />
        )}
      </button>
      <span role="status" className="sr-only">
        {result === "copied" ? "Copied" : result === "failed" ? "Could not copy" : ""}
      </span>
    </>
  );
}

function EditForm({ text, onSave, onCancel }: { text: string; onSave: (text: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = React.useState(text);
  const save = () => {
    if (draft.trim()) onSave(draft.trim());
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="w-full rounded-[20px] bg-surface p-2 shadow-[var(--shadow-card)] has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select/40"
    >
      <textarea
        autoFocus
        aria-label="Edit message"
        value={draft}
        rows={Math.min(8, draft.split("\n").length + 1)}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.setSelectionRange(draft.length, draft.length)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") onCancel();
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            save();
          }
        }}
        className="block w-full resize-none bg-transparent px-2 py-1 text-[15px] leading-6 text-fg outline-none"
      />
      <div className="flex justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className={`h-8 cursor-pointer rounded-full px-3 text-[13px] font-medium text-fg-muted transition-colors hover:bg-muted hover:text-fg ${FOCUS_RING}`}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!draft.trim()}
          className={`h-8 cursor-pointer rounded-full bg-[image:var(--grad-primary)] px-3 text-[13px] font-medium text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)] disabled:cursor-default disabled:opacity-40 ${FOCUS_RING}`}
        >
          Send
        </button>
      </div>
    </form>
  );
}

export function Message({
  from,
  text,
  children,
  streaming = false,
  error,
  name,
  avatar,
  time,
  onRetry,
  onEdit,
  version,
  onVersionChange,
  actions,
  className = "",
}: MessageProps) {
  const [editing, setEditing] = React.useState(false);
  const editRef = React.useRef<HTMLButtonElement>(null);
  const refocusRef = React.useRef(false);
  const mine = from === "user";
  const writer = name ?? (mine ? "You" : "Assistant");
  const empty = !text && !children;
  /* The way the text moves when someone goes to another version. */
  const [turned, setTurned] = React.useState<"back" | "on" | null>(null);
  const turn = (step: 1 | -1) => {
    if (!version) return;
    setTurned(step === 1 ? "on" : "back");
    onVersionChange?.(version.current + step);
  };

  /* The edit button returns only after the form closes, so focus it then. */
  React.useLayoutEffect(() => {
    if (editing || !refocusRef.current) return;
    refocusRef.current = false;
    editRef.current?.focus();
  }, [editing]);

  const closeEdit = () => {
    refocusRef.current = true;
    setEditing(false);
  };

  return (
    <article
      aria-label={`Message from ${writer}`}
      aria-busy={streaming || undefined}
      className={`group/message flex w-full min-w-0 gap-3 text-left text-fg motion-safe:transition-[opacity,translate,scale] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:starting:translate-y-3 motion-safe:starting:opacity-0 ${mine ? "origin-bottom-right justify-end motion-safe:starting:scale-95" : ""} ${className}`}
    >
      {avatar && !mine && (
        <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-fg-muted [&_svg]:size-4">
          {avatar}
        </span>
      )}
      <div className={`flex min-w-0 flex-col ${mine ? `items-end ${editing ? "w-full" : "max-w-[85%]"}` : "flex-1"}`}>
        {(name || time) && (
          <p className="mb-1 flex min-h-5 items-center gap-2 text-[13px] leading-5">
            {name && <span className="font-medium">{name}</span>}
            {time && <span className="text-[12px] tabular-nums text-fg-subtle">{time}</span>}
          </p>
        )}

        {editing ? (
          <EditForm
            text={text}
            onCancel={closeEdit}
            onSave={(next) => {
              closeEdit();
              if (next !== text) onEdit?.(next);
            }}
          />
        ) : (
          !(empty && error) && (
            <div
              key={version?.current}
              className={[
                turned
                  ? `motion-safe:transition-[opacity,translate,filter] motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:blur-[3px] ${turned === "on" ? "motion-safe:starting:translate-x-4" : "motion-safe:starting:-translate-x-4"}`
                  : "",
                "min-w-0 text-[15px] leading-6 [overflow-wrap:anywhere]",
                children ? "" : "whitespace-pre-wrap",
                mine ? "rounded-[20px] rounded-br-[8px] bg-muted px-4 py-2.5" : "w-full",
              ].join(" ")}
            >
              {children ?? (streaming ? <ArrivingText text={text} /> : text)}
              {streaming &&
                (empty ? (
                  <span className="inline-flex h-6 items-center gap-1">
                    <span className="sr-only">Writing an answer</span>
                    {[0, 1, 2].map((dot) => (
                      <span
                        key={dot}
                        aria-hidden="true"
                        style={{ animationDelay: `${dot * 160}ms` }}
                        className="size-1.5 rounded-full bg-fg-subtle motion-safe:animate-pulse"
                      />
                    ))}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="ml-1 inline-block h-[1.1em] w-[3px] translate-y-[0.2em] rounded-full bg-select motion-safe:animate-pulse"
                  />
                ))}
            </div>
          )
        )}

        {error && (
          <div
            role="alert"
            className="mt-2 flex w-full items-start gap-2 rounded-[14px] bg-danger-soft px-3 py-2.5 text-[13px] leading-5 text-danger-text first:mt-0"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 flex-1">{error}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className={`cursor-pointer rounded-[6px] font-medium underline underline-offset-2 ${FOCUS_RING}`}
              >
                Try again
              </button>
            )}
          </div>
        )}

        {!streaming && !editing && !empty && (
          <div
            className={[
              "mt-1 flex max-w-full flex-wrap items-start",
              /* On touch screens there is no hover, so the buttons stay visible. */
              mine
                ? "transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-within:opacity-100 [@media(hover:hover)]:group-hover/message:opacity-100"
                : "-ml-2",
            ].join(" ")}
          >
            {version && version.total > 1 && (
              <span role="group" aria-label="Versions" className="flex h-8 items-center text-[12px] text-fg-muted">
                <button type="button" aria-label="Previous version" disabled={version.current <= 1} onClick={() => turn(-1)} className={`${ICON_BUTTON} !w-6 disabled:pointer-events-none disabled:opacity-35`}>
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <span role="status">
                  <RollingText text={`${version.current}/${version.total}`} />
                </span>
                <button type="button" aria-label="Next version" disabled={version.current >= version.total} onClick={() => turn(1)} className={`${ICON_BUTTON} !w-6 disabled:pointer-events-none disabled:opacity-35`}>
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </span>
            )}
            <CopyAction text={text} />
            {onEdit && (
              <button
                ref={editRef}
                type="button"
                aria-label="Edit"
                title="Edit"
                onClick={() => setEditing(true)}
                className={ICON_BUTTON}
              >
                <Pencil aria-hidden="true" className="size-4" />
              </button>
            )}
            {onRetry && !error && (
              <button type="button" aria-label="Try again" title="Try again" onClick={onRetry} className={`group/retry ${ICON_BUTTON}`}>
                <RotateCcw aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:duration-300 group-active/retry:-rotate-90" />
              </button>
            )}
            {actions}
          </div>
        )}
      </div>
    </article>
  );
}

"use client";

import * as React from "react";
import { Scissors, Undo2 } from "lucide-react";

export interface TokenCounterProps {
  /** The text, when you control it. */
  value?: string;
  /** The text it starts with. */
  defaultValue?: string;
  /** Called with the new text. */
  onValueChange?: (text: string) => void;
  /** Cuts a text into its tokens, in order. Pass the tokenizer of your model here. Without it, the count is an estimate. */
  split?: (text: string) => string[];
  /** The most tokens the model reads. */
  limit?: number;
  /** Shows the single tokens at the start. */
  defaultShowPieces?: boolean;
  /** The name of the field. */
  label?: string;
  /** Text shown in the empty field. */
  placeholder?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
/* The field and the colored copy under it need exactly the same type. */
const TEXT = "col-start-1 row-start-1 min-h-[112px] whitespace-pre-wrap px-3.5 py-3 text-[14px] leading-[24px] [overflow-wrap:anywhere]";
const TINTS = ["bg-[color-mix(in_oklab,var(--series-1)_26%,transparent)]", "bg-[color-mix(in_oklab,var(--series-2)_26%,transparent)]", "bg-[color-mix(in_oklab,var(--series-3)_26%,transparent)]"];
const number = new Intl.NumberFormat("en-US");

/** A simple estimate: short words are one token, long ones are cut, signs count on their own. */
const estimate = (text: string): string[] => text.match(/\s*(?:\p{L}{1,6}(?!\p{L})|\p{L}{1,4}|\p{N}{1,3}|[^\s\p{L}\p{N}])|\s+/gu) ?? [];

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

export function TokenCounter({ value, defaultValue = "", onValueChange, split, limit, defaultShowPieces = false, label = "Your text", placeholder = "Write or paste a text", className = "" }: TokenCounterProps) {
  const [text, setText] = useValue(value, defaultValue, onValueChange);
  const [showPieces, setShowPieces] = React.useState(defaultShowPieces);
  /* The text before it was cut, and what it was cut to. */
  const [cut, setCut] = React.useState<{ before: string; after: string } | null>(null);
  const baseId = React.useId();
  const pieces = React.useMemo(() => (split ?? estimate)(text), [split, text]);
  const words = text.match(/\S+/g)?.length ?? 0;
  const count = pieces.length;
  const max = limit === undefined ? undefined : Math.max(0, limit);
  const over = max !== undefined && count > max ? count - max : 0;
  /* Everything up to here is read. */
  const kept = over ? pieces.slice(0, max).join("") : text;
  /* A tokenizer that changes the text cannot be drawn under it, but it can still count. */
  const matches = pieces.join("") === text;
  const whole = Math.max(1, count, max ?? 0);
  const canUndo = cut !== null && cut.after === text;

  const renderText = () => {
    if (!matches) return text;
    const parts = showPieces ? pieces : [kept, text.slice(kept.length)];
    const end = showPieces ? (max ?? Infinity) : 1;
    return parts.map((part, index) => (
      <React.Fragment key={index}>
        {index === end && over > 0 && (
          /* Takes no room, so the letters stay under the ones you type. */
          <span className="relative">
            <span className="absolute -left-px top-0 h-[1.35em] w-[2px] rounded-full bg-danger motion-safe:transition-[scale] motion-safe:duration-300 motion-safe:starting:scale-y-0" />
          </span>
        )}
        <span className={`rounded-[4px] box-decoration-clone py-[3px] transition-colors duration-200 ${index >= end && over > 0 ? "text-fg-muted line-through decoration-danger/60" : ""} ${showPieces ? (index >= end ? "bg-danger-soft" : TINTS[index % TINTS.length]) : index >= end && part ? "bg-danger-soft" : ""}`}>{part}</span>
      </React.Fragment>
    ));
  };

  return (
    <section aria-label={label} className={`w-full min-w-0 rounded-[22px] bg-surface p-4 text-left text-[13px] leading-5 text-fg shadow-[var(--shadow-card)] ${className}`}>
      <header className="flex items-center justify-between gap-3">
        <label htmlFor={`${baseId}-field`} className="min-w-0 text-[15px] font-medium [overflow-wrap:anywhere]">
          {label}
        </label>
        <button type="button" aria-pressed={showPieces} disabled={!matches} onClick={() => setShowPieces(!showPieces)} className={`h-8 shrink-0 cursor-pointer rounded-full px-3 text-[12px] font-medium transition-colors disabled:cursor-default disabled:opacity-40 ${showPieces ? "bg-select-soft text-select-text" : "bg-subtle text-fg-muted hover:bg-muted hover:text-fg"} ${FOCUS}`}>
          Show tokens
        </button>
      </header>

      <div className="mt-3 max-h-[264px] overflow-y-auto rounded-[14px] bg-subtle has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select">
        <div className="grid">
          <div aria-hidden="true" className={TEXT}>
            {renderText()}
            {"\u200b"}
          </div>
          <textarea
            id={`${baseId}-field`}
            aria-describedby={`${baseId}-count`}
            placeholder={placeholder}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={`${TEXT} size-full resize-none overflow-hidden bg-transparent text-transparent caret-[var(--fg)] outline-none selection:bg-select/25 placeholder:text-fg-subtle`}
          />
        </div>
      </div>

      <div id={`${baseId}-count`} className="mt-3 flex flex-wrap items-baseline gap-x-2">
        <p className={`text-[24px] font-medium leading-8 tracking-[-0.02em] transition-colors duration-300 ${over ? "text-danger-text" : ""}`}>
          <RollingText text={number.format(count)} />
        </p>
        <p className="text-fg-muted">
          {max === undefined ? "" : `of ${number.format(max)} `}
          {(max ?? count) === 1 ? "token" : "tokens"}
          {split ? "" : ", estimated"}
        </p>
        <p className="ml-auto text-[12px] text-fg-muted">
          <RollingText text={`${number.format(words)} ${words === 1 ? "word" : "words"}`} />
        </p>
      </div>

      {max !== undefined && (
        <div aria-hidden="true" className="relative mt-2 h-2 rounded-full bg-track">
          <span style={{ width: `${(count / whole) * 100}%` }} className={`absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${over ? "bg-danger" : "bg-transparent"}`} />
          <span style={{ width: `${(Math.min(count, max) / whole) * 100}%` }} className="absolute inset-y-0 left-0 rounded-full bg-select motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]" />
          {/* The limit moves in from the end when the text outgrows it. */}
          <span style={{ left: `${(max / whole) * 100}%` }} className={`absolute -inset-y-1 w-[2px] -translate-x-full rounded-full bg-fg motion-safe:transition-[left,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${over ? "" : "opacity-0"}`} />
        </div>
      )}

      {max !== undefined && (
        <div className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${over || canUndo ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`} inert={!over && !canUndo}>
          <div className="min-h-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 pt-2.5">
              <p role="status" className="min-w-0 text-[12px] leading-4 text-fg-muted">
                {over ? "The crossed out end is not read." : canUndo ? "Cut at the limit." : ""}
              </p>
              {/* One button for both, so focus stays where it is. */}
              <button
                type="button"
                onClick={() => {
                  if (over) {
                    const after = kept.trimEnd();
                    setCut({ before: text, after });
                    setText(after);
                  } else if (cut && canUndo) {
                    setText(cut.before);
                    setCut(null);
                  }
                }}
                className={`flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-subtle px-3 text-[12px] font-medium transition-colors hover:bg-muted ${FOCUS} focus-visible:ring-inset`}
              >
                {over ? <Scissors aria-hidden="true" className="size-3.5" /> : <Undo2 aria-hidden="true" className="size-3.5" />}
                {over ? "Cut it here" : "Put it back"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

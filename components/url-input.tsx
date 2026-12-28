"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, Globe, LoaderCircle, LockKeyhole, LockKeyholeOpen } from "lucide-react";

export interface UrlCheck {
  /** Whether the page is there. */
  ok: boolean;
  /** The title of the page, shown below the field. */
  title?: string;
  /** Why it is not there. */
  message?: string;
}

export interface UrlInputProps {
  /** What the address is for. */
  label: string;
  /** The address, when you control it. */
  value?: string;
  /** The address it starts with. */
  defaultValue?: string;
  /** Called with every change, and whether the address can be used. */
  onValueChange?: (value: string, valid: boolean) => void;
  /** Looks whether the page is there, on your server. Runs when the field is left, on Enter and after pasting. */
  onCheck?: (address: string, options: { signal: AbortSignal }) => Promise<UrlCheck>;
  /** The kinds of address you allow. Everything else is refused. */
  schemes?: string[];
  /** Takes tracking tags, such as utm_source, off the address. */
  removeTracking?: boolean;
  /** Shown while the field is empty. */
  placeholder?: string;
  /** Sends the address with a form under this name. Left out while the address cannot be used. */
  name?: string;
  /** Help below the field. */
  hint?: string;
  /** What is wrong. It takes the place of the hint. */
  error?: string;
  /** Turns it off. */
  disabled?: boolean;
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

const TRACKING = /^(utm_\w+|\w*clid|mc_[ce]id|_hs\w+|igshid|ref_src|si)$/i;

interface Reading {
  /** The tidy address, when there is one. */
  address?: string;
  /** Its parts: what comes before the name, the name, and the rest. */
  parts?: [string, string, string];
  problem?: string;
  /** What was taken off. */
  removed: string[];
}

function parse(text: string) {
  try {
    return new URL(text);
  } catch {
    return undefined;
  }
}
/** Turns what people type or paste into a clean address, or says why it cannot be one. */
function readAddress(input: string, schemes: string[], removeTracking: boolean): Reading {
  const bare = input.replace(/[\u200b-\u200d\ufeff\s]/g, "").replace(/^[<"'(\[“]+|[>"')\]”,;]+$/g, "");
  if (!bare) return { removed: [] };
  const scheme = /^([a-z][a-z\d+.-]*):(?!\d+(\/|$))/i.exec(bare)?.[1].toLowerCase();
  if (scheme && !schemes.includes(scheme)) return { removed: [], problem: `Addresses that start with ${scheme}: are not allowed` };
  const text = scheme ? bare : `${schemes[0] ?? "https"}://${bare.replace(/^\/+/, "")}`;
  const url = parse(text);
  if (!url) return { removed: [], problem: "This is not a web address yet" };
  if (!/^[^.]+(\.[^.]+)+$/.test(url.hostname) && url.hostname !== "localhost") return { removed: [], problem: "The address needs a name with an ending, such as harbor.example" };
  const removed: string[] = [];
  /* "library.example@other.example" goes to the other one. Without the front part nobody is fooled. */
  if (url.username || url.password) {
    removed.push("the sign-in part");
    url.username = "";
    url.password = "";
  }
  const tags = removeTracking ? [...url.searchParams.keys()].filter((key) => TRACKING.test(key)) : [];
  tags.forEach((key) => url.searchParams.delete(key));
  if (tags.length) removed.push(tags.length === 1 ? "1 tracking tag" : `${tags.length} tracking tags`);
  const rest = url.pathname + url.search + url.hash;
  const end = rest === "/" ? "" : rest;
  return { address: `${url.protocol}//${url.host}${end}`, parts: [`${url.protocol}//`, url.host, end], removed };
}

export function UrlInput({
  label,
  value,
  defaultValue = "",
  onValueChange,
  onCheck,
  schemes = ["https", "http"],
  removeTracking = true,
  placeholder = "harbor.example",
  name,
  hint,
  error,
  disabled = false,
  className = "",
}: UrlInputProps) {
  const [text, setText] = useValue(value, defaultValue);
  const [focused, setFocused] = React.useState(false);
  const [left, setLeft] = React.useState(defaultValue !== "");
  /* What was typed or pasted before it was tidied, and what was taken off. */
  const [before, setBefore] = React.useState<{ text: string; what: string } | null>(null);
  /* What someone put back stays as it is. */
  const [kept, setKept] = React.useState("");
  const [result, setResult] = React.useState<{ address: string; state: "checking" | "failed" | "done"; answer?: UrlCheck } | null>(null);
  const runRef = React.useRef<AbortController | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const id = React.useId();

  const reading = readAddress(text, schemes, false);
  const check = result && result.address === reading.address ? result : null;
  const missing = check?.state === "done" && !check.answer?.ok;
  const problem = error || (left || !/^[\w.:/-]*$/.test(text) ? reading.problem : "") || (missing ? check.answer?.message || "There is no page at this address" : "");
  const good = check?.state === "done" && check.answer?.ok;
  const [scheme, host, rest] = reading.parts ?? ["", text, ""];
  const odd = host.includes("xn--");

  React.useEffect(() => () => runRef.current?.abort(), []);

  const change = (next: string) => {
    setText(next);
    onValueChange?.(next, Boolean(readAddress(next, schemes, false).address));
  };
  /* A check that failed is repeated only when asked for. Leaving the field must not take "Try again" away. */
  const look = async (address: string, again = false) => {
    if (!onCheck || (result?.address === address && !(again && result.state === "failed"))) return;
    runRef.current?.abort();
    const run = new AbortController();
    runRef.current = run;
    setResult({ address, state: "checking" });
    try {
      const answer = await onCheck(address, { signal: run.signal });
      if (!run.signal.aborted) setResult({ address, state: "done", answer });
    } catch {
      if (!run.signal.aborted) setResult({ address, state: "failed" });
    }
  };
  /** Puts the tidy address into the field and has it checked. */
  const settle = (typed: string, again = false) => {
    const found = readAddress(typed, schemes, removeTracking && typed.trim() !== kept);
    if (!found.address) return change(typed.trim());
    if (found.removed.length) setBefore({ text: typed.trim(), what: found.removed.join(" and ") });
    if (found.address !== text) change(found.address);
    void look(found.address, again);
  };

  const Icon = problem ? CircleAlert : good ? CircleCheck : check?.state === "checking" ? LoaderCircle : Globe;
  const Lock = scheme === "https://" ? LockKeyhole : LockKeyholeOpen;
  return (
    <div className={`w-full min-w-0 text-left text-fg ${disabled ? "opacity-50" : ""} ${className}`}>
      <label htmlFor={`${id}-input`} className="mb-1.5 block w-fit text-[13px] font-medium leading-[18px]">
        {label}
      </label>
      <div className={`flex h-10 items-center gap-2.5 rounded-[14px] bg-surface px-3 transition-shadow has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-select ${problem ? "shadow-[0_0_0_1px_var(--danger)]" : "shadow-[var(--shadow-control)]"}`}>
        <Icon
          key={problem ? "bad" : good ? "good" : (check?.state ?? "idle")}
          aria-hidden="true"
          className={`size-4 shrink-0 motion-safe:transition-[scale,opacity] motion-safe:duration-300 motion-safe:starting:scale-50 motion-safe:starting:opacity-0 ${problem ? "text-danger-text" : good ? "text-success-text" : check?.state === "checking" ? "text-select-text motion-safe:animate-spin" : "text-fg-subtle"}`}
        />
        <span className="relative h-full min-w-0 flex-1 text-[14px]">
          <input
            ref={inputRef}
            id={`${id}-input`}
            type="text"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={placeholder}
            value={text}
            disabled={disabled}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${id}-note`}
            onChange={(event) => {
              setLeft(false);
              setBefore(null);
              change(event.target.value);
            }}
            onPaste={(event) => {
              /* Only a paste that fills the whole field is tidied at once. */
              const field = event.currentTarget;
              if (field.selectionEnd! - field.selectionStart! < field.value.length) return;
              const pasted = event.clipboardData.getData("text").trim();
              if (!pasted) return;
              event.preventDefault();
              setLeft(true);
              settle(pasted);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              setLeft(true);
              if (text.trim()) settle(text);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !text.trim()) return;
              setLeft(true);
              settle(text, true);
            }}
            className={`size-full bg-transparent outline-none placeholder:text-fg-subtle ${!focused && reading.parts ? "text-transparent" : ""}`}
          />
          {/* At rest the name stands out, because it alone says where the address goes. */}
          {!focused && reading.parts && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center text-fg-subtle motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
              <span className="truncate">
                {scheme}
                <span className="font-medium text-fg">{host}</span>
                {rest}
              </span>
            </span>
          )}
        </span>
      </div>
      <div id={`${id}-note`} className="mt-1.5 text-[12px] leading-4 text-fg-subtle">
        {problem ? (
          <p className="text-danger-text">{problem}</p>
        ) : reading.parts ? (
          <p className="flex items-start gap-1.5 text-fg-muted">
            <Lock aria-hidden="true" className={`mt-px size-3.5 shrink-0 ${scheme === "https://" ? "" : "text-warning-text"}`} />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {check?.state === "checking" ? "Looking at " : check?.state === "failed" ? "Could not look at " : good && check.answer?.title ? `${check.answer.title}, at ` : "Goes to "}
              <span className="font-medium text-fg">{host}</span>
              {scheme === "http://" && ", without encryption"}
              {odd && ". The name has letters of another alphabet, look twice"}
            </span>
            {check?.state === "failed" && (
              <button
                type="button"
                onClick={() => {
                  /* This button goes away, so the field takes the focus. */
                  inputRef.current?.focus();
                  void look(check.address, true);
                }}
                className="-my-1 shrink-0 cursor-pointer rounded-full px-2 py-1 font-medium text-select-text outline-none hover:bg-subtle focus-visible:ring-2 focus-visible:ring-select"
              >
                Try again
              </button>
            )}
          </p>
        ) : (
          hint && <p>{hint}</p>
        )}
      </div>
      <div inert={!before} className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${before ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden pr-1">
          <p className="flex items-center justify-between gap-2 pt-1 text-[12px] leading-4 text-fg-muted">
            <span className="min-w-0">Took off {before?.what}</span>
            <button
              type="button"
              onClick={() => {
                if (!before) return;
                setKept(before.text);
                change(before.text);
                setBefore(null);
                inputRef.current?.focus();
              }}
              className="my-0.5 shrink-0 cursor-pointer rounded-full bg-subtle px-2.5 py-1.5 font-medium text-fg outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-select"
            >
              Put back
            </button>
          </p>
        </div>
      </div>
      <span role="status" className="sr-only">
        {error ? "" : [problem, before && `Took off ${before.what}`, good && "The page is there", check?.state === "failed" && "The check did not work"].filter(Boolean).join(". ")}
      </span>
      {name && !disabled && reading.address && <input type="hidden" name={name} value={reading.address} />}
    </div>
  );
}

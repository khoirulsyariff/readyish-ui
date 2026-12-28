"use client";

import * as React from "react";
import { ChevronsUpDown } from "lucide-react";
import { useReducedMotion } from "motion/react";

export interface SelectOption {
  value: string;
  label: string;
  /** A few more words, such as an address or a price. */
  detail?: string;
  /** The heading it stands under. Options of one group follow each other. */
  group?: string;
  /** Shows it, but it cannot be chosen. */
  disabled?: boolean;
}

export interface SelectProps {
  /** The name of the field. */
  label: string;
  /** The choices, in the order they are listed. */
  options: SelectOption[];
  /** The chosen value, when you control it. */
  value?: string;
  /** The value it starts with. */
  defaultValue?: string;
  /** Called with the new value. */
  onValueChange?: (value: string) => void;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Sends the value with a form under this name. */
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

const EDGE = 8;
const REACH = 190;
const EASE = "cubic-bezier(0.22,1,0.36,1)";
/** Lower case, without accents, so "o" finds "Österby". */
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Select({
  label,
  options,
  value,
  defaultValue = "",
  onValueChange,
  placeholder = "Choose one",
  name,
  hint,
  error,
  disabled = false,
  className = "",
}: SelectProps) {
  const [chosen, setChosen] = useValue(value, defaultValue, onValueChange);
  const [phase, setPhase] = React.useState<"closed" | "open" | "leaving">("closed");
  const [active, setActive] = React.useState(-1);
  const fieldRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const markRef = React.useRef<HTMLSpanElement>(null);
  /* Where and when the mouse went down on the field, so one press can open, move and choose. */
  const pressRef = React.useRef<{ y: number; at: number } | null>(null);
  const typedRef = React.useRef({ text: "", at: 0 });
  const still = useReducedMotion();
  const id = React.useId();

  const open = phase === "open";
  const current = options.find((option) => option.value === chosen);
  const free = options.flatMap((option, index) => (option.disabled ? [] : [index]));
  const groups = options.reduce<{ name?: string; rows: number[] }[]>((all, option, index) => {
    const last = all[all.length - 1];
    if (last && last.name === option.group) return [...all.slice(0, -1), { ...last, rows: [...last.rows, index] }];
    return [...all, { name: option.group, rows: [index] }];
  }, []);
  const rowOf = (index: number) => document.getElementById(`${id}-${index}`);
  const note = error || hint;

  /* The list opens around the field: the chosen row lies exactly on it, and the rest grows out above and below. */
  React.useLayoutEffect(() => {
    const field = fieldRef.current;
    const panel = panelRef.current;
    if (!open || !field || !panel) return;
    panel.getAnimations().forEach((animation) => animation.cancel());
    panel.showPopover();
    const box = field.getBoundingClientRect();
    const low = EDGE;
    const high = window.innerHeight - EDGE;
    const middle = box.top + box.height / 2;
    panel.style.width = `${box.width}px`;
    panel.style.left = `${box.left}px`;
    panel.style.height = "";
    const row = panel.querySelector<HTMLElement>("[aria-selected=true]") ?? panel.querySelector<HTMLElement>("[role=option]");
    const natural = panel.scrollHeight;
    const center = row ? row.offsetTop + row.offsetHeight / 2 : natural / 2;
    const ideal = middle - center;
    const top = Math.max(low, ideal, middle - REACH);
    const bottom = Math.min(high, ideal + natural, middle + REACH);
    const fits = bottom - top >= Math.min(natural, 150);
    const height = fits ? bottom - top : Math.min(natural, REACH * 1.5, high - low);
    const place = fits ? top : Math.min(Math.max(low, ideal), high - height);
    panel.style.height = `${height}px`;
    panel.style.top = `${place}px`;
    panel.scrollTop = fits ? top - ideal : center - height / 2;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const from = Math.max(0, middle - place - box.height / 2);
    const under = Math.max(0, height - from - box.height);
    panel.animate([{ clipPath: `inset(${from}px 0px ${under}px 0px round 14px)` }, { clipPath: "inset(-60px -60px -60px -60px round 18px)" }], { duration: 320, easing: EASE });
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const leave = (event: Event) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || fieldRef.current?.contains(target)) return;
      setPhase("closed");
    };
    const shut = () => setPhase("closed");
    window.addEventListener("pointerdown", leave, true);
    window.addEventListener("scroll", leave, true);
    window.addEventListener("resize", shut);
    return () => {
      window.removeEventListener("pointerdown", leave, true);
      window.removeEventListener("scroll", leave, true);
      window.removeEventListener("resize", shut);
    };
  }, [open]);

  /* One highlight slides from row to row. */
  React.useLayoutEffect(() => {
    const mark = markRef.current;
    const row = document.getElementById(`${id}-${active}`);
    if (!mark || !open) return;
    const fresh = !mark.style.height;
    mark.style.opacity = row ? "1" : "0";
    if (!row) return;
    mark.style.transform = `translateY(${row.offsetTop}px)`;
    mark.style.height = `${row.offsetHeight}px`;
    if (fresh) mark.getAnimations().forEach((animation) => animation.finish());
  }, [active, open, id]);

  const show = (at = options.findIndex((option) => option.value === chosen && !option.disabled)) => {
    if (disabled) return;
    setActive(at >= 0 ? at : (free[0] ?? -1));
    setPhase("open");
  };
  const choose = (index: number) => {
    const option = options[index];
    if (!open || !option || option.disabled) return;
    if (option.value !== chosen) setChosen(option.value);
    const panel = panelRef.current;
    const row = rowOf(index);
    const box = fieldRef.current?.getBoundingClientRect();
    if (still || !panel || !row || !box) return setPhase("closed");
    /* The list folds back to the chosen row, and that row comes to rest in the field. */
    const from = row.offsetTop - panel.scrollTop;
    const path = [
      { clipPath: "inset(0px 0px 0px 0px round 18px)", transform: "none" },
      { clipPath: `inset(${Math.max(0, from)}px 0px ${Math.max(0, panel.offsetHeight - from - row.offsetHeight)}px 0px round 14px)`, transform: `translateY(${box.top + box.height / 2 - row.getBoundingClientRect().top - row.offsetHeight / 2}px)` },
    ];
    setPhase("leaving");
    panel.animate(path, { duration: 240, easing: EASE, fill: "forwards" }).onfinish = () => setPhase((now) => (now === "leaving" ? "closed" : now));
  };
  const move = (index: number | undefined) => {
    if (index === undefined) return;
    setActive(index);
    rowOf(index)?.scrollIntoView({ block: "nearest" });
  };
  /* Letters typed soon after each other are one word. The same letter again goes to the next match. */
  const typeAhead = (letter: string, now: number) => {
    const before = now - typedRef.current.at < 700 ? typedRef.current.text : "";
    const text = before + plain(letter);
    typedRef.current = { text, at: now };
    const same = [...text].every((each) => each === text[0]);
    const word = same ? text[0] : text;
    const from = open ? active : options.findIndex((option) => option.value === chosen);
    const order = [...free.filter((index) => (same ? index > from : index >= from)), ...free];
    const found = order.find((index) => plain(options[index].label).startsWith(word));
    if (!open) show(found);
    else move(found);
  };
  const handleKey = (event: React.KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey) return;
    const at = free.indexOf(active);
    const typing = event.timeStamp - typedRef.current.at < 700 && typedRef.current.text !== "";
    const letter = event.key.length === 1 && (event.key !== " " || typing);
    const acts: Record<string, () => void> = open
      ? {
          ArrowDown: () => move(free[Math.min(free.length - 1, at + 1)]),
          ArrowUp: () => (event.altKey ? choose(active) : move(free[Math.max(0, at - 1)])),
          PageDown: () => move(free[Math.min(free.length - 1, at + 6)]),
          PageUp: () => move(free[Math.max(0, at - 6)]),
          Home: () => move(free[0]),
          End: () => move(free[free.length - 1]),
          Enter: () => choose(active),
          " ": () => choose(active),
          Escape: () => setPhase("closed"),
        }
      : { ArrowDown: () => show(), ArrowUp: () => show(), Enter: () => show(), " ": () => show(), Home: () => show(free[0]), End: () => show(free[free.length - 1]) };
    if (event.key === "Tab" && open) return setPhase("closed");
    const act = letter ? () => typeAhead(event.key, event.timeStamp) : acts[event.key];
    if (!act) return;
    event.preventDefault();
    if (open) event.stopPropagation();
    act();
  };

  return (
    <div className={`w-full min-w-0 text-left text-fg ${disabled ? "opacity-50" : ""} ${className}`}>
      <p id={`${id}-label`} onClick={() => fieldRef.current?.focus()} className="mb-1.5 w-fit cursor-default text-[13px] font-medium leading-[18px]">
        {label}
      </p>
      <button
        ref={fieldRef}
        type="button"
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-describedby={note ? `${id}-note` : undefined}
        aria-invalid={error ? true : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        disabled={disabled}
        onPointerDown={(event) => {
          pressRef.current = null;
          if (event.button || event.pointerType !== "mouse") return;
          pressRef.current = { y: event.clientY, at: event.timeStamp };
          if (open) setPhase("closed");
          else show();
        }}
        onClick={(event) => {
          /* The mouse has opened it while going down already. */
          if (event.detail && pressRef.current) return;
          if (open) setPhase("closed");
          else show();
        }}
        onKeyDown={handleKey}
        onKeyUp={(event) => event.key === " " && event.preventDefault()}
        className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[14px] bg-surface py-1.5 pl-3 pr-2.5 text-left text-[13px] leading-[18px] outline-none transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-select disabled:cursor-default ${error ? "shadow-[0_0_0_1px_var(--danger)]" : "shadow-[var(--shadow-control)]"}`}
      >
        <span className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${current ? "" : "text-fg-subtle"}`}>{current?.label ?? placeholder}</span>
        {current?.detail && <span className="max-w-[45%] shrink-0 text-right text-[12px] text-fg-muted">{current.detail}</span>}
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
      </button>
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-[12px] leading-4 ${error ? "text-danger-text" : "text-fg-subtle"}`}>
          {note}
        </p>
      )}

      {phase !== "closed" && (
        <div
          ref={panelRef}
          id={`${id}-list`}
          popover="manual"
          role="listbox"
          aria-labelledby={`${id}-label`}
          onPointerDown={(event) => event.preventDefault()}
          className={`fixed inset-auto m-0 overflow-y-auto overscroll-contain rounded-[18px] border-0 px-1 py-1 text-left text-fg shadow-[var(--shadow-overlay)] [background:linear-gradient(var(--raised),var(--raised))_var(--bg)] [scrollbar-width:none] ${open ? "" : "pointer-events-none"}`}
        >
          <span ref={markRef} aria-hidden="true" className="absolute inset-x-1 top-0 rounded-[13px] bg-muted motion-safe:transition-[transform,height] motion-safe:duration-150 motion-safe:ease-out dark:bg-track" />
          {groups.map((group) => (
            <div key={group.rows[0]} role={group.name ? "group" : "presentation"} aria-labelledby={group.name ? `${id}-group-${group.rows[0]}` : undefined}>
              {group.name && (
                <p id={`${id}-group-${group.rows[0]}`} className="px-2 pb-1 pt-2.5 text-[12px] leading-4 text-fg-muted">
                  {group.name}
                </p>
              )}
              {group.rows.map((index) => {
                const option = options[index];
                return (
                  <div
                    key={option.value}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={option.value === chosen}
                    aria-disabled={option.disabled || undefined}
                    onPointerMove={() => !option.disabled && index !== active && setActive(index)}
                    onPointerUp={(event) => {
                      const press = pressRef.current;
                      pressRef.current = null;
                      /* A press that opened the list chooses only after it has moved or was held. */
                      if (press && event.timeStamp - press.at > 60 && (Math.abs(event.clientY - press.y) > 8 || event.timeStamp - press.at > 500)) choose(index);
                    }}
                    onClick={() => choose(index)}
                    className={`relative flex min-h-9 cursor-pointer scroll-my-1.5 items-center gap-2 px-2 py-1.5 text-[13px] leading-[18px] ${option.disabled ? "cursor-default opacity-45" : ""}`}
                  >
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{option.label}</span>
                    {option.detail && <span className="max-w-[45%] shrink-0 text-right text-[12px] text-fg-muted">{option.detail}</span>}
                    <span className="size-4 shrink-0">{option.value === chosen && <DrawnCheck className="size-4 text-select-text" />}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {!options.length && <p className="px-2 py-2.5 text-[13px] leading-[18px] text-fg-muted">Nothing to choose from yet</p>}
        </div>
      )}
      {name && !disabled && current && <input type="hidden" name={name} value={current.value} />}
    </div>
  );
}

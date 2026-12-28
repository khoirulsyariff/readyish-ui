"use client";

import * as React from "react";

export interface ToggleGroupItem {
  /** A unique value. It is sent with a form. */
  value: string;
  label: string;
  /** Shorter text for the button. Screen readers still get the full label. */
  short?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface ToggleGroupProps {
  /** The toggles, from left to right. */
  items: ToggleGroupItem[];
  /** The heading above the row. */
  label: string;
  /** The values that are on, when you control them. */
  value?: string[];
  /** The values that are on at the start. */
  defaultValue?: string[];
  /** Called with all values that are on, in the order of the row. */
  onValueChange?: (value: string[]) => void;
  /** Lets several be on. Turned off, a new one switches the last one off. */
  multiple?: boolean;
  /** For items that follow each other, such as days or sizes: a line below reads neighbors as one range. */
  ordered?: boolean;
  /** What that line says while nothing is on. */
  emptyText?: string;
  /** Sends the values with a form under this name. */
  name?: string;
  /** Help below the row. */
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

/** Neighbors become one range: "Monday to Wednesday, Friday". */
function ranges(items: ToggleGroupItem[], isOn: (item?: ToggleGroupItem) => boolean) {
  return items
    .flatMap((item, start) => {
      if (!isOn(item) || isOn(items[start - 1])) return [];
      const after = items.findIndex((other, index) => index > start && !isOn(other));
      const run = items.slice(start, after < 0 ? undefined : after);
      return run.length > 2 ? [`${item.label} to ${run[run.length - 1].label}`] : run.map((other) => other.label);
    })
    .join(", ");
}

export function ToggleGroup({
  items,
  label,
  value,
  defaultValue = [],
  onValueChange,
  multiple = true,
  ordered = false,
  emptyText = "None",
  name,
  hint,
  error,
  disabled = false,
  className = "",
}: ToggleGroupProps) {
  const [chosen, setChosen] = useValue(value, defaultValue, onValueChange);
  const [stop, setStop] = React.useState<string | null>(null);
  const baseId = React.useId();
  /* A press that travels over several toggles sets all of them the same way. */
  const drag = React.useRef<{ from: number; on: boolean; before: string[]; moved: boolean } | null>(null);
  const isOn = (item?: ToggleGroupItem) => item !== undefined && chosen.includes(item.value);
  const usable = items.filter((item) => !item.disabled);
  const home = usable.find((item) => item.value === stop) ?? usable.find(isOn) ?? usable[0];

  const commit = (next: string[]) => {
    const sorted = items.filter((item) => next.includes(item.value)).map((item) => item.value);
    if (sorted.join("\n") !== items.filter(isOn).map((item) => item.value).join("\n")) setChosen(sorted);
  };
  const toggle = (item: ToggleGroupItem) => {
    setStop(item.value);
    if (isOn(item)) commit(chosen.filter((other) => other !== item.value));
    else commit(multiple ? [...chosen, item.value] : [item.value]);
  };
  const paint = (event: React.PointerEvent<HTMLDivElement>) => {
    const stroke = drag.current;
    if (!stroke || !multiple || !event.buttons) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-toggle]");
    if (!hit || !event.currentTarget.contains(hit)) return;
    const to = Number(hit.dataset.toggle);
    if (to === stroke.from && !stroke.moved) return;
    stroke.moved = true;
    const inside = (index: number) => index >= Math.min(stroke.from, to) && index <= Math.max(stroke.from, to);
    commit(items.filter((item, index) => (inside(index) && !item.disabled ? stroke.on : stroke.before.includes(item.value))).map((item) => item.value));
  };
  const walk = (event: React.KeyboardEvent<HTMLButtonElement>, item: ToggleGroupItem) => {
    const at = usable.indexOf(item);
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: usable.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = usable[(next + usable.length) % usable.length];
    document.getElementById(`${baseId}-${items.indexOf(target)}`)?.focus();
  };

  return (
    <div className={`w-full min-w-0 text-left text-fg ${className}`}>
      <p id={`${baseId}-label`} className={`text-[13px] font-medium ${disabled ? "opacity-50" : ""}`}>
        {label}
      </p>
      <div
        role="toolbar"
        aria-labelledby={`${baseId}-label`}
        aria-describedby={error || hint ? `${baseId}-note` : undefined}
        aria-disabled={disabled || undefined}
        onPointerMove={paint}
        className={`mt-2 flex w-full touch-pan-y select-none gap-1 rounded-[16px] bg-subtle p-1 ${error ? "shadow-[0_0_0_1px_var(--danger)]" : ""} ${disabled ? "opacity-50" : ""}`}
      >
        {items.map((item, index) => {
          const on = isOn(item);
          const left = isOn(items[index - 1]);
          const right = isOn(items[index + 1]);
          /* Off, it waits folded against the neighbor it will grow out of. */
          const origin = left ? "origin-left" : right ? "origin-right" : "origin-center";
          const folded = left || right ? "scale-x-0" : "scale-75";
          return (
            <button
              key={item.value}
              id={`${baseId}-${index}`}
              type="button"
              data-toggle={index}
              aria-pressed={on}
              aria-label={item.short || !item.label ? item.label || item.value : undefined}
              title={item.short ? item.label : undefined}
              disabled={disabled || item.disabled}
              tabIndex={item === home ? 0 : -1}
              onFocus={() => setStop(item.value)}
              onKeyDown={(event) => walk(event, item)}
              onPointerDown={(event) => {
                if (event.button === 0) drag.current = { from: index, on: !on, before: chosen, moved: false };
              }}
              onClick={(event) => {
                /* The click that ends a stroke has done its work already. Keys have no detail. */
                if (event.detail && drag.current?.moved) return;
                toggle(item);
              }}
              className={`relative isolate flex min-h-9 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[12px] px-1.5 text-[13px] font-medium leading-4 outline-none transition-colors duration-200 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-select focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:cursor-default [&_svg]:size-4 [&_svg]:shrink-0 ${
                on ? "text-inverse-fg" : `text-fg-muted ${disabled || item.disabled ? "" : "hover:text-fg"}`
              } ${item.disabled && !disabled ? "opacity-40" : ""}`}
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 -z-10 bg-inverse motion-safe:[transition:scale_.3s_cubic-bezier(0.22,1,0.36,1),left_.12s,right_.12s,border-radius_.2s,opacity_.08s] ${
                  left ? "-left-[2.5px] rounded-l-none" : "left-0 rounded-l-[12px]"
                } ${right ? "-right-[2.5px] rounded-r-none" : "right-0 rounded-r-[12px]"} ${origin} ${on ? "opacity-100" : `opacity-0 ${folded}`}`}
              />
              {item.icon}
              <span className="min-w-0 text-center [overflow-wrap:anywhere]">{item.short ?? item.label}</span>
            </button>
          );
        })}
      </div>
      {ordered && (
        <p role="status" className="mt-2 text-[13px] leading-[18px] text-fg-muted">
          {ranges(items, isOn) || emptyText}
        </p>
      )}
      {(error || hint) && (
        <p id={`${baseId}-note`} className={`mt-2 text-[12px] leading-4 ${error ? "text-danger-text" : "text-fg-subtle"}`}>
          {error || hint}
        </p>
      )}
      {name && !disabled && items.filter(isOn).map((item) => <input key={item.value} type="hidden" name={name} value={item.value} />)}
    </div>
  );
}

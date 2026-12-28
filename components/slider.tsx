"use client";

import * as React from "react";

export interface SliderMark {
  /** Where it sits on the scale. */
  value: number;
  /** The word under the track. Pressing it goes there. Leave it out for a bare dot. */
  label?: string;
}

export interface SliderProps {
  /** The name of the setting, shown above the track. */
  label: string;
  /** The chosen values, when you control them: one number for one handle, two for a range. */
  value?: number[];
  /** The values it starts with. One number gives one handle, two give a range. */
  defaultValue?: number[];
  /** Called while someone moves a handle. */
  onValueChange?: (value: number[]) => void;
  /** Called once a handle is let go. Good for slow work such as loading results. */
  onValueCommit?: (value: number[]) => void;
  /** The low end of the scale. */
  min?: number;
  /** The high end of the scale. */
  max?: number;
  /** How far one arrow key goes. Dragging snaps to it too. */
  step?: number;
  /** The smaller step while Shift is held. Dragging slows down to match. Leave it out to always use the normal step. */
  fineStep?: number;
  /** Places worth knowing on the scale. */
  marks?: SliderMark[];
  /** Turns a number into the text in the bubble. */
  formatValue?: (value: number) => string;
  /** What the two handles of a range are called for screen readers. */
  handleLabels?: [string, string];
  /** A line of help under the track. */
  hint?: string;
  /** Says what is wrong. Takes the place of the hint. */
  error?: string;
  /** Posts the values with a form. A range posts two values under this name. */
  name?: string;
  /** Turns it off. */
  disabled?: boolean;
  /** Extra classes for the outer element. */
  className?: string;
}

const KNOB = 22;
/* Space at the sides of the text in a bubble. */
const PAD = 9;
/* Focus that follows the pointer needs no ring. Newer than the types know. */
const QUIET = { preventScroll: true, focusVisible: false } as FocusOptions;
const NO_MARKS: SliderMark[] = [];
const defaultFormat = (value: number) => String(value);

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

/** The width of an element, so a chart can be drawn at its real size. */
function useWidth(initial: number) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(initial);
  React.useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function Slider({
  label,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step = 1,
  fineStep,
  marks = NO_MARKS,
  formatValue = defaultFormat,
  handleLabels = ["From", "To"],
  hint,
  error,
  name,
  disabled = false,
  className = "",
}: SliderProps) {
  const [chosen, setChosen] = useValue(value, defaultValue ?? [min], onValueChange);
  const [held, setHeld] = React.useState<number | null>(null);
  const [trackRef, width] = useWidth(360);
  const [firstRef, firstWidth] = useWidth(20);
  const [secondRef, secondWidth] = useWidth(20);
  const inputs = React.useRef<(HTMLInputElement | null)[]>([]);
  const drag = React.useRef<{ handle: number; x: number; from: number; raw: number; moved: boolean; values: number[] } | null>(null);
  const id = React.useId();

  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const values = (chosen.length ? chosen.slice(0, 2) : [min]).map(clamp).sort((a, b) => a - b);
  const range = values.length === 2;
  const share = (at: number) => (max > min ? (clamp(at) - min) / (max - min) : 0);
  const place = (at: number) => `calc(${KNOB / 2}px + (100% - ${KNOB}px) * ${share(at)})`;
  const message = error || hint;

  const move = (handle: number, next: number, fine: boolean) => {
    const size = (fine && fineStep) || step;
    const snapped = next >= max ? max : Number((min + Math.round((next - min) / size) * size).toPrecision(12));
    const kept = Math.min(handle === 0 && range ? values[1] : max, Math.max(handle === 1 ? values[0] : min, snapped));
    const list = values.map((old, index) => (index === handle ? kept : old));
    if (kept !== values[handle]) setChosen(list);
    return list;
  };
  const valueAt = (x: number) => {
    const box = trackRef.current?.getBoundingClientRect();
    return box ? min + ((x - box.left - KNOB / 2) / Math.max(1, box.width - KNOB)) * (max - min) : min;
  };
  /* The handle a press on the track means. */
  const nearest = (at: number) => (!range || at < values[0] ? 0 : at > values[1] ? 1 : at - values[0] <= values[1] - at ? 0 : 1);

  const handlePointerDown = (event: React.PointerEvent) => {
    if (disabled || event.button !== 0) return;
    const knob = (event.target as HTMLElement).closest<HTMLElement>("[data-knob]");
    const at = valueAt(event.clientX);
    const handle = knob ? Number(knob.dataset.knob) : nearest(at);
    event.currentTarget.setPointerCapture(event.pointerId);
    inputs.current[handle]?.focus(QUIET);
    /* A finger may only want to scroll past, so its press counts once it moves sideways or lifts. */
    const sure = event.pointerType !== "touch" || knob !== null;
    drag.current = { handle, x: event.clientX, from: event.clientX, raw: knob ? values[handle] : at, moved: sure, values: sure && !knob ? move(handle, at, event.shiftKey) : values };
    setHeld(handle);
  };
  const handlePointerMove = (event: React.PointerEvent) => {
    const now = drag.current;
    if (!now) return;
    now.raw += ((event.clientX - now.x) / Math.max(1, width - KNOB)) * (max - min) * (event.shiftKey && fineStep ? 0.1 : 1);
    now.x = event.clientX;
    now.moved = now.moved || Math.abs(event.clientX - now.from) > 6;
    if (!now.moved) return;
    /* A handle that meets the other one hands the drag over, so nothing gets stuck. */
    if (range && values[0] === values[1] && now.raw !== values[0]) {
      now.handle = now.raw < values[0] ? 0 : 1;
      inputs.current[now.handle]?.focus(QUIET);
      setHeld(now.handle);
    }
    now.values = move(now.handle, now.raw, event.shiftKey);
  };
  const handlePointerEnd = (event: React.PointerEvent) => {
    const now = drag.current;
    if (!now) return;
    drag.current = null;
    setHeld(null);
    if (event.type === "pointercancel" && !now.moved) return;
    onValueCommit?.(now.moved ? now.values : move(now.handle, now.raw, event.shiftKey));
  };
  const handleKeyDown = (event: React.KeyboardEvent, handle: number) => {
    const at = values[handle];
    const size = (event.shiftKey && fineStep) || step;
    const next = { ArrowRight: at + size, ArrowUp: at + size, ArrowLeft: at - size, ArrowDown: at - size, PageUp: at + step * 10, PageDown: at - step * 10, Home: min, End: max }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    move(handle, next, event.shiftKey);
  };

  /* Bubbles sit above their handles. When two come close they push each other aside and join. */
  const sizes = [firstWidth, secondWidth].map((size) => size + PAD * 2);
  const centers = values.map((at) => KNOB / 2 + (width - KNOB) * share(at));
  const joined = range && centers[1] - centers[0] < (sizes[0] + sizes[1]) / 2 + 2;
  const inside = (left: number, size: number) => Math.max(0, Math.min(left, width - size));
  const start = joined ? inside((centers[0] + centers[1] - sizes[0] - sizes[1] - 2) / 2, sizes[0] + sizes[1] + 2) : 0;
  const lefts = joined ? [start, start + sizes[0] + 2] : centers.map((center, index) => inside(center - sizes[index] / 2, sizes[index]));
  const glide = held === null ? "motion-safe:transition-[left,right,transform,scale] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]" : "motion-safe:transition-[scale] motion-safe:duration-200";

  return (
    <div role={range ? "group" : undefined} aria-labelledby={range ? `${id}-label` : undefined} className={`w-full min-w-0 text-left text-fg ${disabled ? "opacity-50" : ""} ${className}`}>
      <label id={`${id}-label`} htmlFor={range ? undefined : `${id}-0`} className="block text-sm font-medium leading-5">
        {label}
      </label>
      <div aria-hidden="true" className="relative mt-2 h-7">
        {values.map((at, index) => (
          <div
            key={index}
            style={{ transform: `translateX(${lefts[index]}px)`, paddingInline: PAD }}
            className={`absolute left-0 top-0 flex h-6 items-center whitespace-nowrap text-[12px] font-medium transition-colors duration-200 ${joined ? (index ? "rounded-l-[4px] rounded-r-[12px]" : "rounded-l-[12px] rounded-r-[4px]") : "rounded-[12px]"} ${held === index ? "bg-inverse text-inverse-fg" : "bg-muted"} ${held === null ? "motion-safe:transition-[transform,background-color,color,border-radius] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]" : ""}`}
          >
            <div ref={index ? secondRef : firstRef}>
              <RollingText text={formatValue(at)} />
            </div>
          </div>
        ))}
      </div>
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onMouseDown={(event) => event.preventDefault()}
        className={`relative h-8 touch-pan-y select-none ${disabled ? "" : "cursor-pointer"}`}
      >
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-track">
          <span style={{ left: range ? place(values[0]) : 0, right: `calc(100% - ${place(values[values.length - 1])})` }} className={`absolute inset-y-0 bg-select ${glide}`} />
        </span>
        {marks.map((mark) => {
          const lit = mark.value <= values[values.length - 1] && (!range || mark.value >= values[0]);
          return <span key={mark.value} aria-hidden="true" style={{ left: place(mark.value) }} className={`absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-300 ${lit ? "bg-white/80" : "bg-fg-subtle/60"}`} />;
        })}
        {values.map((at, index) => (
          <span key={index} className={`pointer-events-none absolute inset-0 ${held === index ? "z-10" : ""}`}>
            {/* The real range input keeps keys, forms and screen readers native. The pointer is handled above. */}
            <input
              ref={(node) => {
                inputs.current[index] = node;
              }}
              id={`${id}-${index}`}
              type="range"
              name={name}
              min={min}
              max={max}
              step={fineStep ?? step}
              value={at}
              disabled={disabled}
              aria-label={range ? handleLabels[index] : undefined}
              aria-valuetext={formatValue(at)}
              aria-invalid={error ? true : undefined}
              aria-describedby={message ? `${id}-message` : undefined}
              onChange={(event) => move(index, Number(event.target.value), true)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              onKeyUp={(event) => /^(Arrow|Page|Home|End)/.test(event.key) && onValueCommit?.(values)}
              className="peer absolute inset-0 size-full opacity-0"
            />
            <span
              data-knob={index}
              aria-hidden="true"
              style={{ left: place(at), width: KNOB, height: KNOB }}
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.08),0_2px_6px_rgb(0_0_0/0.22)] after:absolute after:-inset-1.5 peer-focus-visible:ring-2 peer-focus-visible:ring-select peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--bg)] ${disabled ? "" : "pointer-events-auto cursor-grab active:cursor-grabbing"} ${glide} ${held === index ? "scale-110" : ""}`}
            />
          </span>
        ))}
      </div>
      {marks.some((mark) => mark.label) && (
        <div className="relative h-6 text-[12px] leading-6 text-fg-muted">
          {marks
            .filter((mark) => mark.label)
            .map((mark) => {
              const at = share(mark.value);
              return (
                <button
                  key={mark.value}
                  type="button"
                  tabIndex={-1}
                  disabled={disabled}
                  onClick={() => {
                    const handle = nearest(mark.value);
                    inputs.current[handle]?.focus(QUIET);
                    onValueCommit?.(move(handle, mark.value, true));
                  }}
                  style={at < 0.06 ? { left: 0 } : at > 0.94 ? { right: 0 } : { left: place(mark.value) }}
                  className={`absolute top-0 whitespace-nowrap rounded-[6px] px-0.5 transition-colors enabled:hover:text-fg ${at < 0.06 || at > 0.94 ? "" : "-translate-x-1/2"} ${values.includes(mark.value) ? "font-medium text-fg" : ""}`}
                >
                  {mark.label}
                </button>
              );
            })}
        </div>
      )}
      {message && (
        <p key={error ? "error" : "hint"} id={`${id}-message`} role={error ? "alert" : undefined} className={`mt-1 text-[13px] leading-5 transition-opacity duration-300 starting:opacity-0 ${error ? "text-danger-text" : "text-fg-muted"}`}>
          {message}
        </p>
      )}
    </div>
  );
}

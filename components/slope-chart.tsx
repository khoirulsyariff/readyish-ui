"use client";

import * as React from "react";
import { motion, useInView, useReducedMotion } from "motion/react";

export interface SlopeItem {
  /** A unique name for this line. */
  id: string;
  /** What the line stands for. */
  label: string;
  /** The value at the first moment. */
  start: number;
  /** The value at the second moment. */
  end: number;
}

export type SlopeView = "amount" | "place";

export interface SlopeChartProps {
  /** One line per item. */
  items: SlopeItem[];
  /** The names of the two moments, such as ["2024", "2025"]. */
  moments: [string, string];
  /** Real amounts, or the place in the ranking, when you control it. */
  view?: SlopeView;
  /** The view it starts with. */
  defaultView?: SlopeView;
  /** Called when someone switches between amounts and places. */
  onViewChange?: (view: SlopeView) => void;
  /** Turns an amount into text. */
  formatValue?: (value: number) => string;
  /** Height of the plot in pixels. It grows when there are many items. */
  height?: number;
  /** Says what the chart shows, for screen readers. */
  label?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const VIEWS: { id: SlopeView; text: string }[] = [
  { id: "amount", text: "Amounts" },
  { id: "place", text: "Places" },
];
const EASE = [0.22, 1, 0.36, 1] as const;
const MOVE = "motion-safe:transition-[transform,opacity] motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
const defaultFormat = (value: number) => value.toLocaleString("en-US");
const ordinal = (place: number) => `${place}${place % 100 > 10 && place % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th")}`;

/** Moves labels apart so none covers another, and keeps them inside the plot. */
function spread(places: number[], height: number, room: number) {
  const order = places.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  order.forEach((item, at) => (item.y = Math.max(item.y, at ? order[at - 1].y + room : room / 2)));
  [...order].reverse().forEach((item, at, list) => (item.y = Math.min(item.y, at ? list[at - 1].y - room : height - room / 2)));
  return places.map((_, index) => order.find((item) => item.index === index)!.y);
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

/** Lets people point at the marks of a chart, or walk through them with the arrow keys. */
function useMarks(count: number, right = 1, down = 1) {
  const [picked, setPicked] = React.useState<number | null>(null);
  const [stop, setStop] = React.useState(0);
  const active = picked !== null && picked < count ? picked : null;
  const markProps = (index: number) => ({
    "data-mark": "",
    tabIndex: index === Math.min(stop, count - 1) ? 0 : -1,
    onPointerEnter: () => setPicked(index),
    onPointerLeave: () => setPicked(null),
    onFocus: () => {
      setPicked(index);
      setStop(index);
    },
    onBlur: () => setPicked(null),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Escape") setPicked(null);
      const next = {
        ArrowRight: index + right,
        ArrowLeft: index - right,
        ArrowDown: index + down,
        ArrowUp: index - down,
        Home: 0,
        End: count - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      if (next < 0 || next >= count) return;
      const marks = event.currentTarget.closest("[data-marks]")?.querySelectorAll<SVGElement | HTMLElement>("[data-mark]");
      marks?.[next]?.focus();
    },
  });
  return [active, markProps] as const;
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

export function SlopeChart({
  items,
  moments,
  view,
  defaultView = "amount",
  onViewChange,
  formatValue = defaultFormat,
  height = 220,
  label = "Slope chart",
  className = "",
}: SlopeChartProps) {
  const [mode, setMode] = useValue(view, defaultView, onViewChange);
  const [boxRef, width] = useWidth(440);
  const shown = useInView(boxRef, { once: true, amount: 0.3 });
  const reduced = useReducedMotion();
  const [near, setNear] = React.useState<number | null>(null);
  const [marked, markProps] = useMarks(items.length);
  const active = near ?? marked;

  /* In a narrow chart the amount goes below the name. */
  const narrow = width < 380;
  const line = narrow ? 34 : 22;
  const tall = Math.max(height, items.length * line);
  const all = items.flatMap((item) => [item.start, item.end]);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const placeOf = (key: "start" | "end") => {
    const order = items.map((_, index) => index).sort((a, b) => items[b][key] - items[a][key]);
    return items.map((_, index) => order.indexOf(index) + 1);
  };
  const ranks = { start: placeOf("start"), end: placeOf("end") };
  /* Up in the ranking of the first moment is first in the list, so the arrow keys follow the picture. */
  const list = items.map((item, index) => ({ ...item, from: ranks.start[index], to: ranks.end[index], change: item.start ? Math.round((item.end / item.start - 1) * 100) : null })).sort((a, b) => a.from - b.from);
  const yOf = (value: number, place: number) =>
    mode === "place" ? ((place - 0.5) / Math.max(1, items.length)) * tall : line / 2 + (1 - (value - low) / (high - low || 1)) * (tall - line);
  const [starts, ends] = [list.map((item) => yOf(item.start, item.from)), list.map((item) => yOf(item.end, item.to))];
  const [leftText, rightText] = [spread(starts, tall, line), spread(ends, tall, line)];

  const side = narrow ? 112 : Math.min(150, width * 0.32);
  const [x1, x2] = [narrow ? 80 : side, width - side];
  const signed = (change: number | null) => (change === null ? "New" : `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)}%`);
  const moved = (item: (typeof list)[number]) => (item.from === item.to ? "same place" : `${item.from > item.to ? "up" : "down"} ${Math.abs(item.from - item.to)}`);
  const fade = (index: number) => (active === null || active === index ? 1 : 0.25);

  return (
    <div className={`w-full min-w-0 text-left text-fg ${className}`}>
      <div role="group" aria-label="Show" className="relative ml-auto grid w-fit grid-cols-2 rounded-full bg-track p-0.5 text-[13px] font-medium">
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${mode === "place" ? 100 : 0}%)` }}
          className="absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-[var(--raised)] shadow-[var(--shadow-btn-secondary)] motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={mode === item.id}
            onClick={() => setMode(item.id)}
            className={`relative h-7 rounded-full px-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-select ${mode === item.id ? "text-fg" : "text-fg-muted hover:text-fg"}`}
          >
            {item.text}
          </button>
        ))}
      </div>
      <div ref={boxRef} data-marks="" style={{ height: tall + 32 }} className="relative mt-3 text-[13px] leading-5 [contain:inline-size]">
        <p aria-hidden="true" style={{ right: width - x1 + 12 }} className="absolute top-0 text-[12px] text-fg-muted">
          {moments[0]}
        </p>
        <p aria-hidden="true" style={{ left: x2 + 12 }} className="absolute top-0 text-[12px] text-fg-muted">
          {moments[1]}
        </p>
        <svg width={width} height={tall} aria-hidden="true" className="absolute left-0 top-8 overflow-visible">
          <path d={`M${x1},0V${tall}M${x2},0V${tall}`} stroke="var(--border)" />
          {list.map((item, index) => {
            const rises = mode === "place" ? item.to <= item.from : item.end >= item.start;
            const path = `M${x1},${starts[index]}L${x2},${ends[index]}`;
            const color = rises ? "var(--series-1)" : "var(--series-3)";
            const morph = reduced ? { duration: 0 } : { duration: 0.6, ease: EASE };
            return (
              <g key={item.id} onPointerEnter={() => setNear(index)} onPointerLeave={() => setNear(null)} style={{ opacity: fade(index) }} className="transition-opacity duration-200">
                <path d={path} stroke="transparent" strokeWidth={16} />
                <motion.path
                  initial={false}
                  animate={{ d: path }}
                  transition={morph}
                  pathLength={1}
                  fill="none"
                  strokeWidth={active === index ? 3 : 2}
                  style={{ strokeDashoffset: shown ? 0 : 1, "--wait": `${index * 70}ms`, stroke: color } as React.CSSProperties}
                  className="motion-safe:[transition-delay:var(--wait),0ms] [stroke-dasharray:1] motion-safe:transition-[stroke-dashoffset,stroke] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
                />
                {[
                  [x1, starts[index]],
                  [x2, ends[index]],
                ].map(([x, y], end) => (
                  <circle key={end} r={4.5} stroke="var(--surface)" strokeWidth={2} style={{ transform: `translate(${x}px, ${y}px)`, fill: color }} className="motion-safe:transition-[transform,fill] motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]" />
                ))}
              </g>
            );
          })}
        </svg>
        <ul aria-label={label} className="absolute inset-x-0 top-8">
          {list.map((item, index) => (
            <li
              key={item.id}
              {...markProps(index)}
              aria-label={`${item.label}: ${formatValue(item.start)} in ${moments[0]}, ${formatValue(item.end)} in ${moments[1]}, ${signed(item.change)}. ${ordinal(item.from)} to ${ordinal(item.to)} place`}
              style={{ width: x1 - 8, height: line, transform: `translateY(${leftText[index] - line / 2}px)`, opacity: fade(index) }}
              className={`absolute left-0 top-0 flex rounded-[6px] pr-1 ${narrow ? "flex-col items-end justify-center text-[12px] leading-4" : "items-center justify-end gap-1.5"} outline-none focus-visible:ring-2 focus-visible:ring-select ${MOVE}`}
            >
              <span className="min-w-0 max-w-full truncate font-medium">{item.label}</span>
              <span className="shrink-0 text-fg-muted">
                <RollingText text={mode === "place" ? ordinal(item.from) : formatValue(item.start)} />
              </span>
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="absolute top-8" style={{ left: x2 }}>
          {list.map((item, index) => (
            <p
              key={item.id}
              onPointerEnter={() => setNear(index)}
              onPointerLeave={() => setNear(null)}
              style={{ width: side, height: line, transform: `translateY(${rightText[index] - line / 2}px)`, opacity: fade(index) }}
              className={`absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap pl-3 ${MOVE}`}
            >
              <span className="font-medium">
                <RollingText text={mode === "place" ? ordinal(item.to) : formatValue(item.end)} />
              </span>
              <span key={mode} className="text-fg-muted motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                {mode === "place" ? moved(item) : signed(item.change)}
              </span>
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

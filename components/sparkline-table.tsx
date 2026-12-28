"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useInView } from "motion/react";

export interface SparklineTableRow {
  id: string;
  label: string;
  /** A short line under the name. */
  detail?: string;
  /** One value per moment, oldest first. */
  values: number[];
  /** Which way is good news. It colors the change. Leave it out when neither is. */
  goodWhen?: "up" | "down";
  /** Turns the values of this row into text, when they need another unit. */
  formatValue?: (value: number) => string;
}

export interface SparklineTableProps {
  /** One row per trend. */
  rows: SparklineTableRow[];
  /** The moments all rows share, oldest first, such as weeks. */
  labels: string[];
  /** Says what the table shows. */
  label: string;
  /** The heading of the first column. */
  nameHeading?: string;
  /** Turns a value into text. */
  formatValue?: (value: number) => string;
  /** Called with the moment someone looks at, or null when they are done. */
  onMomentChange?: (index: number | null) => void;
  /** Shown when there are no rows. */
  emptyMessage?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const plain = (value: number) => value.toLocaleString("en-US");
const EASE = "motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
/* The most common step while the pointer moves is one moment, so it glides fast. */
const FOLLOW = `motion-safe:duration-150 ${EASE}`;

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

function pathOf(values: number[]) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (index: number) => (values.length > 1 ? (index / (values.length - 1)) * 100 : 50);
  const y = (value: number) => (high > low ? 86 - ((value - low) / (high - low)) * 72 : 50);
  return { x, y, line: values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(2)} ${y(value).toFixed(2)}`).join("") };
}

export function SparklineTable({ rows, labels, label, nameHeading = "Name", formatValue = plain, onMomentChange, emptyMessage = "Nothing to show yet", className = "" }: SparklineTableProps) {
  const last = labels.length - 1;
  /* The moment someone looks at. Without one, the table shows the latest. */
  const [picked, setPicked] = React.useState<number | null>(null);
  const [holding, setHolding] = React.useState(false);
  const tableRef = React.useRef<HTMLTableElement>(null);
  const seen = useInView(tableRef, { once: true, amount: 0.3 });
  const at = Math.max(0, Math.min(last, picked ?? last));
  const share = last > 0 ? (at / last) * 100 : 50;

  const show = (next: number | null) => {
    if (next === picked) return;
    setPicked(next);
    onMomentChange?.(next);
  };
  const scrub = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    show(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * last))));
  };
  /* A mouse only looks while it is there. A finger has to leave to let you read, so its moment stays. */
  const scrubbing = {
    onPointerDown: scrub,
    onPointerMove: scrub,
    onPointerLeave: (event: React.PointerEvent) => event.pointerType === "mouse" && !holding && show(null),
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    const next = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 4, PageUp: at + 4, Home: 0, End: last }[event.key];
    if (event.key === "Escape") show(null);
    if (next === undefined) return;
    event.preventDefault();
    show(Math.max(0, Math.min(last, next)));
  };

  return (
    <div className={`@container w-full min-w-0 overflow-hidden rounded-[22px] bg-surface text-left text-[13px] text-fg shadow-[var(--shadow-card)] ${className}`}>
      <table ref={tableRef} aria-label={label} className="w-full table-fixed border-collapse">
        <thead>
          <tr className="h-14 border-b border-border text-[12px] text-fg-muted">
            <th scope="col" className="w-[34%] pl-4 pr-2 text-left font-normal">
              {nameHeading}
            </th>
            <th scope="col" className="px-2 font-normal">
              <span className="flex h-4 items-center justify-between gap-2 text-left">
                <span className={`truncate font-medium transition-colors duration-200 ${picked === null ? "" : "text-select-text"}`}>
                  <RollingText text={labels[at] ?? ""} />
                </span>
                {picked === null && <span className="hidden text-fg-subtle @md:inline">Latest</span>}
              </span>
              <span
                role="slider"
                tabIndex={last > 0 ? 0 : -1}
                aria-label="Moment"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, last)}
                aria-valuenow={at}
                aria-valuetext={labels[at]}
                onKeyDown={handleKeyDown}
                {...scrubbing}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setHolding(true);
                  scrub(event);
                }}
                onPointerUp={() => setHolding(false)}
                onPointerCancel={() => setHolding(false)}
                className="group/moment relative mt-1 block h-5 cursor-ew-resize touch-pan-y outline-none"
              >
                <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-track" />
                <span aria-hidden="true" style={{ width: `${share}%` }} className={`absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-select motion-safe:transition-[width] ${FOLLOW}`} />
                <span
                  aria-hidden="true"
                  style={{ left: `${share}%` }}
                  className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.1),0_1px_4px_rgb(0_0_0/0.25)] group-focus-visible/moment:ring-2 group-focus-visible/moment:ring-select motion-safe:transition-[left] ${FOLLOW}`}
                />
              </span>
            </th>
            <th scope="col" className="w-[27%] pl-2 pr-4 text-right font-normal">
              <span className="block leading-4">Since {labels[0]}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { x, y, line } = pathOf(row.values.length ? row.values : [0]);
            const value = row.values[at] ?? row.values[row.values.length - 1] ?? 0;
            const first = row.values[0] ?? 0;
            const change = value - first;
            const percent = first ? Math.round((change / Math.abs(first)) * 100) : null;
            const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : Minus;
            const good = change && row.goodWhen ? (change > 0) === (row.goodWhen === "up") : undefined;
            const write = row.formatValue ?? formatValue;
            return (
              <tr key={row.id} className="group/row">
                <th scope="row" className="py-0 pl-4 pr-2 text-left font-normal">
                  <span className="block font-medium leading-[18px] [overflow-wrap:anywhere]">{row.label}</span>
                  {row.detail && <span className="hidden truncate text-[12px] leading-4 text-fg-muted @sm:block">{row.detail}</span>}
                </th>
                <td className="px-2 py-0">
                  <span className="sr-only">
                    From {write(first)} to {write(row.values[row.values.length - 1] ?? 0)}, lowest {write(Math.min(...row.values, Infinity))}, highest {write(Math.max(...row.values, -Infinity))}
                  </span>
                  <div aria-hidden="true" {...scrubbing} className="relative h-14 cursor-ew-resize touch-pan-y">
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                      <path d={line} fill="none" stroke="var(--track-strong)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                    {/* The part up to the moment is drawn in full color. */}
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{ clipPath: `inset(-4px ${seen ? 100 - share : 100}% -4px -4px)` }}
                      className={`absolute inset-0 size-full overflow-visible motion-safe:transition-[clip-path] ${picked === null ? `motion-safe:duration-700 ${EASE}` : FOLLOW}`}
                    >
                      <path d={line} fill="none" stroke="var(--series-1)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <span style={{ left: `${share}%` }} className={`absolute inset-y-0 w-px -translate-x-1/2 bg-select transition-opacity duration-200 motion-safe:transition-[left,opacity] ${FOLLOW} ${picked === null ? "opacity-0" : "opacity-40"}`} />
                    <span
                      style={{ left: `${x(Math.min(at, row.values.length - 1))}%`, top: `${y(value)}%` }}
                      className={`absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--series-1)] shadow-[0_0_0_2px_var(--surface)] motion-safe:transition-[left,top,opacity] ${FOLLOW} ${seen ? "" : "opacity-0"}`}
                    />
                  </div>
                </td>
                <td className="py-0 pl-2 pr-4 text-right">
                  <span className="flex justify-end text-[14px] font-medium leading-5">
                    <RollingText text={write(value)} />
                  </span>
                  <span className={`flex items-center justify-end gap-0.5 text-[12px] leading-4 transition-colors duration-200 ${good === undefined ? "text-fg-muted" : good ? "text-success-text" : "text-danger-text"}`}>
                    <Icon aria-hidden="true" className="size-3" />
                    <span className="sr-only">{change > 0 ? "up" : change < 0 ? "down" : "no change"}</span>
                    <RollingText text={percent === null ? write(Math.abs(change)) : `${Math.abs(percent)}%`} />
                  </span>
                </td>
              </tr>
            );
          })}
          {!rows.length && (
            <tr>
              <td colSpan={3} className="px-4 py-10 text-center text-fg-muted">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

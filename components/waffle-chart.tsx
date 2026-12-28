"use client";

import * as React from "react";
import { useInView } from "motion/react";

export interface WafflePart {
  /** A unique name for this part. */
  id: string;
  /** What the part is. */
  label: string;
  /** Its size, in any unit. */
  value: number;
  /** Any CSS color. Without it, the chart colors are used in order. */
  color?: string;
}

export interface WaffleChartProps {
  /** The parts that make up the whole. */
  parts: WafflePart[];
  /** Id of the part that is gathered, or null for none, when you control it. */
  selected?: string | null;
  /** Id of the part that is gathered at the start. */
  defaultSelected?: string | null;
  /** Called when someone gathers a part, with null when they let go of it. */
  onSelectedChange?: (id: string | null) => void;
  /** What the whole is, such as "visitors". */
  unit?: string;
  /** Turns an amount into text. */
  formatValue?: (value: number) => string;
  /** Says what the chart shows, for screen readers. */
  label?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--warning)", "var(--series-3)", "var(--danger)"];
const defaultFormat = (value: number) => value.toLocaleString("en-US");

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

/** Divides 100 squares fairly: whole ones first, then the largest leftovers. */
function divide(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) return values.map(() => 0);
  const exact = values.map((value) => (value / total) * 100);
  const missing = 100 - exact.reduce((sum, share) => sum + Math.floor(share), 0);
  const order = exact.map((share, index) => ({ index, rest: share - Math.floor(share) })).sort((a, b) => b.rest - a.rest);
  const extra = new Set(order.slice(0, Math.round(missing)).map((item) => item.index));
  return exact.map((share, index) => Math.floor(share) + (extra.has(index) ? 1 : 0));
}

/** The simplest way to say a share, such as "about 2 in 5". */
function inWords(share: number) {
  const options = [2, 3, 4, 5, 6, 8, 10, 20, 50, 100].map((of) => ({ of, count: Math.round(share * of) })).filter((option) => option.count > 0);
  const found = options.find((option) => Math.abs(option.count / option.of - share) < 0.015) ?? options[options.length - 1];
  if (!found) return "fewer than 1 in 100";
  if (found.count === found.of) return share === 1 ? "everything" : "nearly everything";
  return `${Math.abs(found.count / found.of - share) < 0.0005 ? "" : "about "}${found.count} in ${found.of}`;
}

export function WaffleChart({
  parts,
  selected,
  defaultSelected = null,
  onSelectedChange,
  unit = "",
  formatValue = defaultFormat,
  label = "Shares of the whole",
  className = "",
}: WaffleChartProps) {
  const [picked, setPicked] = useValue<string | null>(selected, defaultSelected, onSelectedChange);
  const [near, setNear] = React.useState<string | null>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const shown = useInView(boxRef, { once: true, amount: 0.3 });

  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const counts = divide(parts.map((part) => part.value));
  const list = parts.map((part, index) => ({ ...part, count: counts[index], share: part.value / (total || 1), color: part.color ?? COLORS[index % COLORS.length] }));
  const part = list.find((item) => item.id === picked);
  /* The gathered part goes first, so its squares can be counted in rows of ten. */
  const order = part ? [part, ...list.filter((item) => item !== part)] : list;
  const starts = new Map(order.map((item, index) => [item.id, order.slice(0, index).reduce((sum, other) => sum + other.count, 0)]));
  const lit = near ?? part?.id ?? null;
  const toggle = (id: string) => setPicked(part?.id === id ? null : id);
  const percent = (share: number) => (share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`);

  return (
    <div className={`flex w-full min-w-0 flex-wrap items-center gap-x-6 gap-y-4 text-left text-fg ${className}`}>
      <div ref={boxRef} aria-hidden="true" onPointerLeave={() => setNear(null)} className="relative aspect-square w-[212px] max-w-full shrink-0">
        {!total && Array.from({ length: 100 }, (_, index) => <Square key={index} at={index} color="var(--track)" />)}
        {list.flatMap((item) =>
          Array.from({ length: item.count }, (_, index) => {
            const at = (starts.get(item.id) ?? 0) + index;
            return (
              <Square
                key={`${item.id}-${index}`}
                at={at}
                color={item.color}
                opacity={!shown ? 0 : lit && lit !== item.id ? 0.22 : 1}
                small={!shown}
                delay={near ? 0 : (Math.floor(at / 10) + (at % 10)) * 12}
                onPointerEnter={() => setNear(item.id)}
                onClick={() => toggle(item.id)}
              />
            );
          }),
        )}
      </div>
      <div className="min-w-[150px] flex-1 basis-[150px]">
        <div role="status">
          <p className="text-[24px] font-medium leading-8 tracking-[-0.02em]">
            <RollingText text={part ? percent(part.share) : formatValue(total)} />
          </p>
          <p className="min-h-10 text-[13px] leading-5 text-fg-muted">
            {part ? (
              <>
                {part.label}, {inWords(part.share)}
                <br />
                {formatValue(part.value)} {unit}
              </>
            ) : (
              <>
                {unit || "In total"}
                <br />
                {total ? `One square is ${formatValue(Math.round(total / 100) || total / 100)}` : "Nothing to show yet"}
              </>
            )}
          </p>
        </div>
        <ul aria-label={label} className="-ml-2 mt-2">
          {list.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={item === part}
                onClick={() => toggle(item.id)}
                onPointerEnter={() => setNear(item.id)}
                onPointerLeave={() => setNear(null)}
                className={`flex min-h-8 w-full items-center gap-2 rounded-[10px] px-2 py-1 text-left text-[13px] leading-5 outline-none transition-colors duration-200 hover:bg-subtle focus-visible:ring-2 focus-visible:ring-select ${item === part ? "bg-subtle font-medium" : ""}`}
              >
                <span aria-hidden="true" style={{ background: item.color }} className="size-2.5 shrink-0 rounded-[3px]" />
                <span className="min-w-0 flex-1 break-words">{item.label}</span>
                <span className="shrink-0 tabular-nums text-fg-muted">{percent(item.share)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Square({
  at,
  color,
  opacity = 1,
  small = false,
  delay = 0,
  ...events
}: { at: number; color: string; opacity?: number; small?: boolean; delay?: number } & Pick<React.ComponentProps<"span">, "onClick" | "onPointerEnter">) {
  return (
    <span
      {...events}
      style={{ transform: `translate(${(at % 10) * 100}%, ${Math.floor(at / 10) * 100}%)`, opacity, transitionDelay: `${delay}ms` }}
      className="absolute left-0 top-0 size-[10%] p-[1.5px] motion-safe:transition-[transform,opacity] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
    >
      <span style={{ background: color, scale: small ? "0.4" : "1", transitionDelay: `${delay}ms` }} className="block size-full rounded-[5px] motion-safe:transition-[scale] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none" />
    </span>
  );
}

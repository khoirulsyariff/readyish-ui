"use client";

import * as React from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";

export interface UptimeOutage {
  /** When it began, such as "14:10". */
  start: string;
  /** How long it took. */
  minutes: number;
  /** What people noticed. */
  label: string;
  /** True when things were slow or partly broken, not down. It does not lower the percentage. */
  partial?: boolean;
}

export interface UptimeDay {
  /** The day, such as "2026-03-14". */
  date: string;
  /** What went wrong. Leave it out for a good day. */
  outages?: UptimeOutage[];
  /** True when nothing was measured. The day does not count. */
  unknown?: boolean;
}

export interface UptimeBarsLanguage {
  /** The twelve months, January first. */
  months?: readonly string[];
  /** Short months. Without them, the first three letters. */
  monthsShort?: readonly string[];
  /** The seven days of the week, Sunday first. */
  weekdays?: readonly string[];
  /** Short days. Without them, the first three letters. */
  weekdaysShort?: readonly string[];
  /** Whether the day or the month is written first. Without it, the month. */
  order?: "day" | "month";
  /** Other words, such as { noProblems: "Tidak ada gangguan" }. WORDS below lists them all, and parts in braces are filled in. */
  words?: Partial<Record<keyof typeof WORDS, string>>;
}

export interface UptimeBarsProps {
  /** The service. */
  name: string;
  /** The days, oldest first. The oldest are left out when there is no room. */
  days: UptimeDay[];
  /** Date of the open day, or null for none, when you control it. */
  selected?: string | null;
  /** Date of the day that is open at the start. */
  defaultSelected?: string | null;
  /** Called when someone opens a day, with null when they close it. */
  onSelectedChange?: (date: string | null) => void;
  /** Height of the bars in pixels. */
  height?: number;
  /** Month and day names and other words in another language. Leave it out for English. */
  language?: UptimeBarsLanguage;
  /** Extra classes for the outer element. */
  className?: string;
}

const STEP = 9;
const DAY = 24 * 60;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WORDS = {
  upDay: "up in 1 day",
  upDays: "up in {count} days",
  notMeasured: "Not measured",
  notYet: "Not measured yet",
  nothing: "Nothing measured yet",
  noProblems: "No problems",
  down: "{time} down",
  slow: "{time} slow",
  minutes: "{count} min",
  hours: "{count} h",
  perDay: "{name}, day by day",
};
const ENGLISH: UptimeBarsLanguage = {};
/** Fills in the parts in braces. */
const fill = (text: string, parts: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, part: string) => String(parts[part] ?? ""));
const shorten = (names: readonly string[]) => names.map((name) => [...name].slice(0, 3).join(""));
/** Writes a day by hand, because servers and browsers do not always write it the same way. */
const writeDay = (date: string, { months = MONTHS, monthsShort = shorten(months), weekdays = WEEKDAYS, weekdaysShort = shorten(weekdays), order = "month" }: UptimeBarsLanguage) => {
  const at = new Date(`${date}T00:00:00Z`);
  const [weekday, day, month] = [weekdaysShort[at.getUTCDay()], at.getUTCDate(), monthsShort[at.getUTCMonth()]];
  return order === "day" ? `${weekday} ${day} ${month}` : `${weekday}, ${month} ${day}`;
};
const minuteOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const lost = (day: UptimeDay, partial: boolean) => (day.outages ?? []).filter((outage) => Boolean(outage.partial) === partial).reduce((all, outage) => all + outage.minutes, 0);
/** Never rounds up to 100% when something was down. */
const percent = (share: number) => `${(Math.floor(share * 10000) / 100).toFixed(share === 1 ? 0 : 2)}%`;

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

/** Sits beside a point of the chart, on the side with more room, and glides to the next one. */
function ChartTip({ x, y, width, title, rows }: { x: number; y: number; width: number; title: string; rows: { name?: string; value: string; color?: string }[] }) {
  const left = x > width / 2;
  return (
    <div
      aria-hidden="true"
      style={{
        maxWidth: Math.max(120, (left ? x : width - x) - 12),
        transform: `translate(${x}px, ${y}px) translate(${left ? "calc(-100% - 12px)" : "12px"}, -50%)`,
      }}
      className="pointer-events-none absolute left-0 top-0 z-10 w-max rounded-[12px] bg-inverse px-3 py-2 text-left text-[13px] leading-5 text-inverse-fg shadow-[var(--shadow-overlay)] motion-safe:transition-[transform,opacity] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:starting:opacity-0"
    >
      <p className="text-[12px] font-medium leading-4 opacity-65">{title}</p>
      {rows.map((row, index) => (
        <p key={index} className="mt-1 flex items-center gap-2">
          {row.color && <span style={{ background: row.color }} className="size-2 shrink-0 rounded-full" />}
          {row.name && <span className="min-w-0 flex-1 opacity-65">{row.name}</span>}
          <span className="font-medium tabular-nums">{row.value}</span>
        </p>
      ))}
    </div>
  );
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

export function UptimeBars({ name, days, selected, defaultSelected = null, onSelectedChange, height = 40, language = ENGLISH, className = "" }: UptimeBarsProps) {
  const words = { ...WORDS, ...language.words };
  const say = (date: string) => writeDay(date, language);
  const lengthOf = (minutes: number) => [minutes >= 60 ? fill(words.hours, { count: Math.floor(minutes / 60) }) : "", minutes < 60 || minutes % 60 ? fill(words.minutes, { count: minutes % 60 }) : ""].filter(Boolean).join(" ");
  const verdict = (day: UptimeDay) => {
    if (day.unknown) return words.notMeasured;
    const [down, slow] = [lost(day, false), lost(day, true)];
    return [down && fill(words.down, { time: lengthOf(down) }), slow && fill(words.slow, { time: lengthOf(slow) })].filter(Boolean).join(", ") || words.noProblems;
  };
  const [openDate, setOpenDate] = useValue<string | null>(selected, defaultSelected, onSelectedChange);
  const [boxRef, width] = useWidth(440);
  const shown = useInView(boxRef, { once: true, amount: 0.3 });
  const reduced = useReducedMotion();
  const panelId = React.useId();

  const fit = Math.max(7, Math.floor((width + 3) / STEP));
  const list = days.slice(-fit);
  const [active, markProps] = useMarks(list.length);
  const cell = list.length ? Math.min(16, (width + 3) / list.length) : STEP;
  const measured = list.filter((day) => !day.unknown);
  const uptime = 1 - measured.reduce((all, day) => all + lost(day, false), 0) / (measured.length * DAY || 1);
  const open = list.find((day) => day.date === openDate);
  const place = open ? list.indexOf(open) : 0;
  const move = reduced ? { duration: 0 } : { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div
      className={`w-full min-w-0 text-left text-fg ${className}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpenDate(null);
      }}
    >
      <div className="flex items-baseline justify-between gap-3 text-[13px] leading-5">
        <p className="min-w-0 font-medium">{name}</p>
        <p className="shrink-0 text-fg-muted">
          {measured.length ? (
            <>
              <span className="font-medium text-fg">
                <RollingText text={percent(uptime)} />
              </span>{" "}
              {list.length === 1 ? words.upDay : fill(words.upDays, { count: list.length })}
            </>
          ) : (
            words.notYet
          )}
        </p>
      </div>
      <div ref={boxRef} data-marks="" style={{ height }} className="relative mt-2 [contain:inline-size]">
        <ul aria-label={fill(words.perDay, { name })}>
          {list.map((day, index) => {
            const [down, slow] = [lost(day, false), lost(day, true)];
            /* A bad day loses a piece at the top: the longer it took, the larger the piece. */
            const piece = down || slow ? 24 + Math.min(1, Math.sqrt((down || slow) / 480)) * 60 : 0;
            const isOpen = day === open;
            return (
              <li key={day.date} style={{ left: index * cell, width: cell, height }} className="absolute top-0">
                <button
                  type="button"
                  {...markProps(index)}
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? panelId : undefined}
                  aria-label={`${say(day.date)}: ${verdict(day)}`}
                  onClick={() => setOpenDate(isOpen ? null : day.date)}
                  style={{ transform: `scaleY(${shown ? 1 : 0})`, transitionDelay: shown && active === null && !open ? `${index * 10}ms` : "0ms", opacity: open && !isOpen && active !== index ? 0.55 : 1 }}
                  className="group flex size-full origin-bottom flex-col gap-0.5 rounded-[4px] pr-[3px] outline-none motion-safe:transition-[transform,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                >
                  {piece > 0 && <span style={{ height: `${piece}%` }} className={`w-full shrink-0 rounded-[3px] group-focus-visible:ring-2 group-focus-visible:ring-select ${down ? "bg-danger" : "bg-warning"}`} />}
                  <span className={`w-full flex-1 rounded-[3px] group-focus-visible:ring-2 group-focus-visible:ring-select ${day.unknown ? "bg-track-strong" : "bg-success"}`} />
                </button>
              </li>
            );
          })}
        </ul>
        {active !== null && list[active] !== open && (
          <ChartTip x={active * cell + (cell - 3) / 2} y={height / 2} width={width} title={say(list[active].date)} rows={[{ value: verdict(list[active]) }]} />
        )}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-[12px] leading-4 text-fg-subtle">
        <span>{list[0] ? say(list[0].date) : words.nothing}</span>
        <span>{list.length > 1 ? say(list[list.length - 1].date) : ""}</span>
      </div>

      {/* The day unfolds into its 24 hours. */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.section
            key="day"
            id={panelId}
            aria-label={say(open.date)}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={move}
            className="overflow-hidden"
          >
            <div className="relative pt-3">
              <span
                aria-hidden="true"
                style={{ transform: `translateX(${place * cell + (cell - 3) / 2 - 5}px) rotate(45deg)` }}
                className="absolute left-0 top-2 size-2.5 rounded-[2px] bg-subtle motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
              <div className="relative rounded-[14px] bg-subtle p-3.5">
                <p role="status" className="flex flex-wrap justify-between gap-x-3 text-[13px] leading-5">
                  <span className="font-medium">{say(open.date)}</span>
                  <span className="text-fg-muted">{verdict(open)}</span>
                </p>
                <div aria-hidden="true" className={`relative mt-2.5 h-3 overflow-hidden rounded-[4px] transition-colors duration-300 ${open.unknown ? "bg-track-strong" : "bg-success"}`}>
                  <AnimatePresence initial={false}>
                    {(open.outages ?? []).map((outage, index) => (
                      <motion.span
                        key={index}
                        initial={{ scaleX: 0, opacity: 0 }}
                        animate={{ scaleX: 1, opacity: 1 }}
                        exit={{ scaleX: 0, opacity: 0 }}
                        transition={move}
                        style={{ left: `${(minuteOf(outage.start) / DAY) * 100}%`, width: `max(4px, ${(Math.min(outage.minutes, DAY - minuteOf(outage.start)) / DAY) * 100}%)` }}
                        className={`absolute inset-y-0 shadow-[0_0_0_2px_var(--subtle)] motion-safe:transition-[left,width,background-color] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${outage.partial ? "bg-warning" : "bg-danger"}`}
                      />
                    ))}
                  </AnimatePresence>
                </div>
                <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] leading-4 tabular-nums text-fg-subtle">
                  {["00:00", "06:00", "12:00", "18:00", "24:00"].map((hour) => (
                    <span key={hour}>{hour}</span>
                  ))}
                </div>
                {Boolean(open.outages?.length) && (
                  <ul className="mt-2 space-y-1.5 text-[13px] leading-5">
                    {open.outages?.map((outage, index) => (
                      <li key={`${open.date}-${index}`} className="flex flex-wrap gap-x-2.5 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                        <span className="shrink-0 tabular-nums text-fg-muted">{outage.start}</span>
                        <span className="min-w-0 flex-1 basis-40">{outage.label}</span>
                        <span className={`ml-auto shrink-0 tabular-nums ${outage.partial ? "text-warning-text" : "text-danger-text"}`}>
                          {fill(outage.partial ? words.slow : words.down, { time: lengthOf(outage.minutes) })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

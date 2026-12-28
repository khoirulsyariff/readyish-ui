"use client";

import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

export interface BalanceCurrency {
  /** The code of the currency, such as "USD". */
  code: string;
  /** How much of it one unit of the account's own currency buys. */
  rate: number;
}

export interface BalanceItem {
  /** A unique name for this payment. */
  id: string;
  /** Who it goes to or comes from. */
  label: string;
  /** The day it is expected, such as "2026-03-28". */
  day: string;
  /** The amount in the smallest unit, such as cents. Less than zero goes out. */
  amount: number;
}

export interface BalanceCardLanguage {
  /** The twelve months, January first. */
  months?: readonly string[];
  /** Short months. Without them, the first three letters. */
  monthsShort?: readonly string[];
  /** Whether the day or the month is written first. Without it, the month. */
  order?: "day" | "month";
  /** Other words, such as { hide: "Sembunyikan" }. WORDS below lists them all, and parts in braces are filled in. */
  words?: Partial<Record<keyof typeof WORDS, string>>;
}

export interface BalanceCardProps {
  /** The name of the account. */
  label: string;
  /** What is there now, in the smallest unit, such as cents. For currencies without decimals, whole units. */
  balance: number;
  /** The account's own currency. */
  currency?: string;
  /** Other currencies the amounts can be shown in, with their rates. */
  currencies?: BalanceCurrency[];
  /** When the rates are from, such as "March 14, 09:30". */
  ratesFrom?: string;
  /** The currency the amounts are shown in, when you control it. */
  shownIn?: string;
  /** The currency they start in. */
  defaultShownIn?: string;
  /** Called when someone chooses a currency. */
  onShownInChange?: (code: string) => void;
  /** Whether the amounts are hidden, when you control it. */
  hidden?: boolean;
  /** Whether they start hidden. */
  defaultHidden?: boolean;
  /** Called when someone hides or shows the amounts. */
  onHiddenChange?: (hidden: boolean) => void;
  /** What is expected to come in and go out before payday. */
  upcoming?: BalanceItem[];
  /** The day of the next pay, such as "2026-03-31". */
  payday?: string;
  /** The decimal mark. The other one separates the thousands. */
  decimalMark?: "." | ",";
  /** Month names, their order and other words in another language. Leave it out for English. */
  language?: BalanceCardLanguage;
  /** Extra classes for the outer element. */
  className?: string;
}

const WORDS = {
  hide: "Hide amounts",
  show: "Show amounts",
  hidden: "Hidden",
  areHidden: "Amounts are hidden",
  showIn: "Show amounts in",
  rate: "1 {from} is {rate} {to}, rate of {time}",
  rateOnly: "1 {from} is {rate} {to}",
  left: "Left on payday, {day}",
  leftOnly: "Left after these payments",
  comesIn: "comes in",
  goesOut: "goes out",
  lowest: "Lowest on {day}",
  below: "Below zero on {day}",
  expected: "What to count, by day",
  more: "Show all {count}",
};
const ENGLISH: BalanceCardLanguage = {};
const FEW = 4;
const EASE = "motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const shorten = (names: readonly string[]) => names.map((name) => [...name].slice(0, 3).join(""));
/** Fills in the parts in braces. */
const fill = (text: string, parts: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, part: string) => String(parts[part] ?? ""));
const SIGNS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", KRW: "₩", INR: "₹", IDR: "Rp" };
/* Written without decimals. All others get two. */
const WHOLE = ["IDR", "JPY", "KRW", "VND", "CLP", "ISK"];
const placesOf = (currency: string) => (WHOLE.includes(currency) ? 0 : 2);
/** Writes an amount in the smallest unit by hand, because servers and browsers do not always write money the same way. */
const writeMoney = (amount: number, currency: string, mark: "." | "," = ".", plus = false) => {
  const units = Math.round(amount);
  const places = placesOf(currency);
  const digits = String(Math.abs(units)).padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places).replace(/\B(?=(\d{3})+$)/g, mark === "." ? "," : ".");
  const sign = SIGNS[currency] ?? currency;
  return `${units < 0 ? "−" : plus && units > 0 ? "+" : ""}${sign}${sign.length > 1 ? "\u00a0" : ""}${whole}${places ? mark + digits.slice(-places) : ""}`;
};
/** Writes a rate with as many decimals as its size needs. */
const writeRate = (rate: number, mark: "." | ",") => {
  const [whole, part] = rate.toFixed(rate >= 1000 ? 0 : rate >= 10 ? 2 : 4).split(".");
  return whole.replace(/\B(?=(\d{3})+$)/g, mark === "." ? "," : ".") + (part ? mark + part : "");
};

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

/** An amount that rolls. While hidden, its real digits are not on the page at all, neither for eyes nor for screen readers. */
function Amount({ text, mask }: { text: string; mask?: { digits: string; name: string } }) {
  return (
    <span className="relative inline-flex">
      {mask && <span className="sr-only">{mask.name}</span>}
      <span aria-hidden={mask ? true : undefined} className={`inline-flex motion-safe:transition-[filter] motion-safe:duration-300 ${mask ? "select-none blur-[0.32em]" : ""}`}>
        <RollingText text={mask ? mask.digits : text} />
      </span>
    </span>
  );
}

export function BalanceCard({
  label,
  balance,
  currency = "EUR",
  currencies = [],
  ratesFrom,
  shownIn,
  defaultShownIn,
  onShownInChange,
  hidden,
  defaultHidden = false,
  onHiddenChange,
  upcoming = [],
  payday,
  decimalMark = ".",
  language = ENGLISH,
  className = "",
}: BalanceCardProps) {
  const [concealed, setConcealed] = useValue(hidden, defaultHidden, onHiddenChange);
  const [picked, setPicked] = useValue(shownIn, defaultShownIn ?? currency, onShownInChange);
  const [leftOut, setLeftOut] = React.useState<string[]>([]);
  const [all, setAll] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const listRef = React.useRef<HTMLUListElement>(null);
  const id = React.useId();

  const words = { ...WORDS, ...language.words };
  const { months = MONTHS, monthsShort = shorten(months), order = "month" } = language;
  const writeDay = (day: string) => {
    const at = toDate(day);
    return order === "day" ? `${at.getUTCDate()} ${monthsShort[at.getUTCMonth()]}` : `${monthsShort[at.getUTCMonth()]} ${at.getUTCDate()}`;
  };

  const choices = [{ code: currency, rate: 1 }, ...currencies.filter((item) => item.code !== currency)];
  const { code, rate } = choices.find((item) => item.code === picked) ?? choices[0];
  /* Everything is added up in the account's own currency and converted once, at the end. */
  const money = (amount: number, plus = false) => writeMoney((amount / 10 ** placesOf(currency)) * rate * 10 ** placesOf(code), code, decimalMark, plus);
  /* Always the same length, so a hidden amount does not give away how long it is. */
  const mask = concealed ? { digits: writeMoney(0, code, decimalMark).replace("0", `0${decimalMark === "." ? "," : "."}000`), name: words.hidden } : undefined;

  const items = [...upcoming].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const counted = items.filter((item) => !leftOut.includes(item.id));
  const comesIn = counted.reduce((sum, item) => sum + Math.max(0, item.amount), 0);
  const goesOut = counted.reduce((sum, item) => sum + Math.max(0, -item.amount), 0);
  const left = balance + comesIn - goesOut;
  const lowest = counted.reduce(
    (at, item) => {
      const now = at.now + item.amount;
      return { now, low: now < at.low ? now : at.low, day: now < at.low ? item.day : at.day };
    },
    { now: balance, low: balance, day: "" },
  );
  const stays = Math.max(0, Math.min(1, left / Math.max(1, balance + comesIn)));

  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 36 }}>
      <section aria-labelledby={id} className={`w-full min-w-0 rounded-[22px] bg-surface p-4 text-left text-[13px] leading-5 text-fg shadow-[var(--shadow-card)] ${className}`}>
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h3 id={id} className="min-w-0 text-fg-muted [overflow-wrap:anywhere]">
            {label}
          </h3>
          <button
            type="button"
            aria-pressed={concealed}
            aria-label={words.hide}
            title={concealed ? words.show : words.hide}
            onClick={() => {
              setConcealed(!concealed);
              setTouched(true);
            }}
            className={`relative -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`}
          >
            {[Eye, EyeOff].map((Icon, index) => (
              <Icon key={index} aria-hidden="true" className={`absolute size-4 transition-[opacity] duration-200 motion-safe:transition-[opacity,scale] ${concealed === Boolean(index) ? "" : "opacity-0 motion-safe:scale-50"}`} />
            ))}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="text-[28px] font-medium leading-9 tracking-[-0.02em]">
            <Amount text={money(balance)} mask={mask} />
          </p>
          {choices.length > 1 && (
            <fieldset className="relative isolate flex min-w-0 rounded-full bg-muted p-0.5">
              <legend className="sr-only">{words.showIn}</legend>
              {choices.map((choice) => (
                <label
                  key={choice.code}
                  className={`relative flex h-7 min-w-11 cursor-pointer items-center justify-center rounded-full px-2 text-[12px] font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-select ${choice.code === code ? "text-fg" : "text-fg-muted hover:text-fg"}`}
                >
                  <input type="radio" name={id} checked={choice.code === code} onChange={() => setPicked(choice.code)} className="absolute inset-0 size-full cursor-[inherit] appearance-none rounded-full outline-none" />
                  {choice.code === code && (
                    <motion.span layoutId={`${id}-code`} aria-hidden="true" style={{ borderRadius: 999 }} className="absolute inset-0 -z-10 bg-surface shadow-[var(--shadow-btn-secondary)] dark:bg-track-strong" />
                  )}
                  {choice.code}
                </label>
              ))}
            </fieldset>
          )}
        </div>
        <div className={`grid motion-safe:transition-[grid-template-rows] ${EASE} ${code === currency ? "grid-rows-[0fr]" : "grid-rows-[1fr]"}`}>
          <p aria-hidden={code === currency} className={`min-h-0 overflow-hidden text-[12px] leading-[18px] text-fg-muted transition-opacity duration-300 ${code === currency ? "opacity-0" : ""}`}>
            {fill(ratesFrom ? words.rate : words.rateOnly, { from: currency, to: code, rate: writeRate(rate, decimalMark), time: ratesFrom ?? "" })}
          </p>
        </div>

        {items.length > 0 && (
          <div className="mt-3 rounded-[16px] bg-subtle p-3">
            <p className="text-fg-muted">{payday ? fill(words.left, { day: writeDay(payday) }) : words.leftOnly}</p>
            <p className={`text-[20px] font-medium leading-7 tracking-[-0.01em] transition-colors duration-300 ${left < 0 && !concealed ? "text-danger-text" : ""}`}>
              <Amount text={money(left)} mask={mask} />
            </p>
            {/* All there is until payday: what stays, and what is spoken for. Its shape would tell a hidden amount, so it hides too. */}
            <div aria-hidden="true" className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
              <span style={{ flexGrow: concealed ? 0 : stays }} className={`basis-0 rounded-full bg-select motion-safe:transition-[flex-grow] ${EASE}`} />
              <span style={{ flexGrow: concealed ? 1 : 1 - stays }} className={`basis-0 rounded-full bg-track-strong motion-safe:transition-[flex-grow] ${EASE}`} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-[18px] text-fg-muted">
              {[
                { Icon: ArrowDownLeft, amount: comesIn, text: words.comesIn },
                { Icon: ArrowUpRight, amount: goesOut, text: words.goesOut },
              ].map(({ Icon, amount, text }) => (
                <span key={text} className="flex items-center gap-1">
                  <Icon aria-hidden="true" className="size-3.5" />
                  <span className="font-medium text-fg">
                    <Amount text={money(amount)} mask={mask} />
                  </span>
                  {text}
                </span>
              ))}
            </div>
            <div className={`grid transition-opacity duration-300 motion-safe:transition-[grid-template-rows,opacity] ${lowest.day && !concealed ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`}>
              <p aria-hidden={!lowest.day || concealed} className={`min-h-0 overflow-hidden text-[12px] leading-[18px] ${lowest.low < 0 ? "font-medium text-danger-text" : "text-fg-muted"}`}>
                {lowest.day && !concealed && (
                  <span className="flex flex-wrap gap-x-1 pt-1">
                    {fill(lowest.low < 0 && balance >= 0 ? words.below : words.lowest, { day: writeDay(lowest.day) })}
                    <RollingText text={money(lowest.low)} />
                  </span>
                )}
              </p>
            </div>

            <ul ref={listRef} aria-label={words.expected} className="mt-2 border-t border-border pt-1">
              {(all ? items : items.slice(0, FEW)).map((item) => {
                const on = !leftOut.includes(item.id);
                return (
                  <li key={item.id} className="motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                    <label className="group flex min-h-9 cursor-pointer items-center gap-2.5 py-1">
                      <span className="relative grid size-[18px] shrink-0 place-items-center">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => {
                            setLeftOut(on ? [...leftOut, item.id] : leftOut.filter((other) => other !== item.id));
                            setTouched(true);
                          }}
                          className={`absolute inset-0 size-full cursor-[inherit] appearance-none rounded-[6px] border border-[var(--track-strong)] bg-surface transition-colors checked:border-transparent checked:bg-select focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--subtle)] ${FOCUS}`}
                        />
                        {on && <DrawnCheck className="pointer-events-none relative size-3 text-white" />}
                      </span>
                      <span className={`min-w-0 flex-1 transition-opacity duration-200 [overflow-wrap:anywhere] ${on ? "" : "opacity-55"}`}>
                        <span className="relative">
                          {item.label}
                          <span aria-hidden="true" className={`absolute inset-x-0 top-1/2 h-px origin-left bg-current motion-safe:transition-[scale] ${EASE} ${on ? "scale-x-0" : ""}`} />
                        </span>{" "}
                        <span className="whitespace-nowrap text-[12px] text-fg-muted">{writeDay(item.day)}</span>
                      </span>
                      <span className={`shrink-0 font-medium transition-opacity duration-200 ${on ? "" : "opacity-55"} ${item.amount > 0 && !concealed ? "text-success-text" : ""}`}>
                        <Amount text={money(item.amount, true)} mask={mask} />
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {items.length > FEW && !all && (
              <button
                type="button"
                onClick={() => {
                  setAll(true);
                  /* The button goes away, so the keyboard goes on with the first new payment. */
                  requestAnimationFrame(() => listRef.current?.querySelectorAll<HTMLElement>("input")[FEW]?.focus());
                }}
                className={`-mx-2 h-8 cursor-pointer rounded-full px-2 font-medium text-select-text transition-colors hover:bg-select-soft ${FOCUS}`}
              >
                {fill(words.more, { count: items.length })}
              </button>
            )}
          </div>
        )}
        <span role="status" className="sr-only">
          {touched && (concealed ? words.areHidden : `${payday ? fill(words.left, { day: writeDay(payday) }) : words.leftOnly}: ${money(left)}`)}
        </span>
      </section>
    </MotionConfig>
  );
}

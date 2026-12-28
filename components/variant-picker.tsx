"use client";

import * as React from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";

export interface VariantChoice {
  /** A unique name for this choice within its option. */
  id: string;
  /** How it is called, such as "Sand" or "XL". */
  label: string;
  /** A color to show instead of the text, such as "#d6c7b2". */
  color?: string;
}

export interface VariantOption {
  /** A unique name for this option, such as "size". */
  id: string;
  /** Its heading, such as "Size". */
  label: string;
  /** What there is to choose from, in a sensible order: the closest one is offered when something does not exist. */
  choices: VariantChoice[];
}

export interface Variant {
  /** Its number in your shop. */
  id: string;
  /** The choice for every option id, such as { color: "sand", size: "xl" }. */
  choices: Record<string, string>;
  /** The price in the smallest unit, such as cents. */
  price: number;
  /** How many there are. Zero is sold out. Leave it out when it does not run out. */
  stock?: number;
}

export interface VariantPickerProps {
  /** What people decide, such as color and size. */
  options: VariantOption[];
  /** Every combination that exists. One that is missing here is shown as not made. */
  variants: Variant[];
  /** The id of the chosen variant, when you control it. */
  value?: string;
  /** The id of the variant it starts with. Without it, the first one that is in stock. */
  defaultValue?: string;
  /** Called with the id of the new variant. It always exists, but it can be sold out. */
  onValueChange?: (id: string) => void;
  /** From this number on, it says how many are left. */
  lowStock?: number;
  /** The currency of all amounts, such as "EUR". JPY, IDR and a few others are written without decimals. */
  currency?: string;
  /** The decimal mark. The other one separates the thousands. */
  decimalMark?: "." | ",";
  /** Words in another language. WORDS below lists them all, and parts in braces are filled in. */
  words?: Partial<Record<keyof typeof WORDS, string>>;
  /** Extra classes for the outer element. */
  className?: string;
}

const WORDS = {
  notMade: "{choice} is not made in {others}.",
  never: "{choice} is not made at the moment.",
  take: "Take {name}",
  stay: "Stay with {name}",
  and: "{first} and {last}",
  inStock: "In stock",
  left: "{count} left",
  soldOut: "Sold out",
  notWith: "not made in this combination",
  empty: "Nothing to choose from.",
};
const NO_WORDS = {};
const SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const RAISED = `flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--raised)] px-4 py-1.5 text-[13px] font-medium shadow-[var(--shadow-btn-secondary)] transition-colors hover:bg-muted aria-disabled:cursor-default aria-disabled:opacity-50 motion-safe:active:scale-[0.97] ${FOCUS}`;
/** Fills in the parts in braces. */
const fill = (text: string, parts: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, part: string) => String(parts[part] ?? ""));
const SIGNS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", KRW: "₩", INR: "₹", IDR: "Rp" };
/* Written without decimals. All others get two. */
const WHOLE = ["IDR", "JPY", "KRW", "VND", "CLP", "ISK"];
/** Writes an amount in the smallest unit by hand, because servers and browsers do not always write money the same way. */
const writeMoney = (amount: number, currency: string, mark: "." | "," = ".") => {
  const units = Math.round(amount);
  const places = WHOLE.includes(currency) ? 0 : 2;
  const digits = String(Math.abs(units)).padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places).replace(/\B(?=(\d{3})+$)/g, mark === "." ? "," : ".");
  const sign = SIGNS[currency] ?? currency;
  return `${units < 0 ? "−" : ""}${sign}${sign.length > 1 ? "\u00a0" : ""}${whole}${places ? mark + digits.slice(-places) : ""}`;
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

/** Unfolds what it holds, and folds it away again. */
function Unfold({ show, children }: { show: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="-mx-1 overflow-hidden px-1"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function VariantPicker({
  options,
  variants,
  value,
  defaultValue,
  onValueChange,
  lowStock = 3,
  currency = "EUR",
  decimalMark = ".",
  words: ownWords = NO_WORDS,
  className = "",
}: VariantPickerProps) {
  const [chosen, setChosen] = useValue<string | undefined>(value, defaultValue, (id) => id !== undefined && onValueChange?.(id));
  /* A choice that cannot be combined with the others. Nothing changes until people decide. */
  const [stuck, setStuck] = React.useState<{ option: string; choice: string } | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const uid = React.useId();
  const words = { ...WORDS, ...ownWords };

  const current = variants.find((variant) => variant.id === chosen) ?? variants.find((variant) => variant.stock !== 0) ?? variants[0];
  if (!current || !options.length) return <p className={`rounded-[14px] bg-subtle px-3 py-6 text-center text-[13px] text-fg-muted ${className}`}>{words.empty}</p>;

  const labelOf = (optionId: string, choiceId: string) => options.find((option) => option.id === optionId)?.choices.find((choice) => choice.id === choiceId)?.label ?? choiceId;
  const nameOf = (variant: Variant) => options.map((option) => labelOf(option.id, variant.choices[option.id])).join(", ");
  const match = (optionId: string, choiceId: string) =>
    variants.find((variant) => options.every((option) => variant.choices[option.id] === (option.id === optionId ? choiceId : current.choices[option.id])));
  /** How far a variant is from the current one: other options count most, then being sold out, then the steps between sizes. */
  const distance = (variant: Variant) =>
    options.reduce(
      (sum, option) => {
        const at = (id: string) => option.choices.findIndex((choice) => choice.id === id);
        const steps = Math.abs(at(variant.choices[option.id]) - at(current.choices[option.id]));
        return steps ? sum + 1000 + steps : sum;
      },
      variant.stock === 0 ? 500 : 0,
    );
  const nearest = stuck && variants.filter((variant) => variant.choices[stuck.option] === stuck.choice).sort((a, b) => distance(a) - distance(b))[0];
  /* Name only what really is in the way. If no single choice is, it is all of them together. */
  const others = stuck ? options.filter((option) => option.id !== stuck.option).map((option) => ({ id: option.id, pick: current.choices[option.id] })) : [];
  const blockers = others.filter((other) => !variants.some((variant) => variant.choices[stuck?.option ?? ""] === stuck?.choice && variant.choices[other.id] === other.pick));
  const names = (blockers.length ? blockers : others).map((other) => labelOf(other.id, other.pick));
  const list = names.length > 1 ? fill(words.and, { first: names.slice(0, -1).join(", "), last: names[names.length - 1] }) : (names[0] ?? "");
  const reason = stuck ? fill(nearest ? words.notMade : words.never, { choice: labelOf(stuck.option, stuck.choice), others: list }) : "";

  const pick = (option: string, choice: string) => {
    const found = match(option, choice);
    setStuck(found ? null : { option, choice });
    if (found && found.id !== current.id) setChosen(found.id);
  };
  /** Takes one of the two ways out. The buttons go away, so focus returns to the option. */
  const settle = (id: string) => {
    const option = stuck?.option;
    setStuck(null);
    if (id !== current.id) setChosen(id);
    requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(`[data-option="${option}"] input:checked`)?.focus({ preventScroll: true }));
  };
  const stock = current.stock;
  const low = stock !== undefined && stock > 0 && stock <= lowStock;
  const stockText = stock === 0 ? words.soldOut : low ? fill(words.left, { count: stock }) : words.inStock;

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} className={`w-full min-w-0 rounded-[22px] bg-surface p-4 text-left text-[13px] leading-5 text-fg shadow-[var(--shadow-card)] ${className}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-[24px] font-medium leading-8 tracking-[-0.02em]">
            <RollingText text={writeMoney(current.price, currency, decimalMark)} />
          </p>
          <p role="status" className={`flex items-center gap-1.5 text-[13px] font-medium transition-colors ${stock === 0 ? "text-fg-muted" : low ? "text-warning-text" : "text-success-text"}`}>
            <span aria-hidden="true" className={`size-2 rounded-full transition-colors ${stock === 0 ? "bg-track-strong" : low ? "bg-warning" : "bg-success"}`} />
            <RollingText text={stockText} />
          </p>
        </div>

        {options.map((option) => {
          const held = stuck?.option === option.id;
          const picked = held ? stuck.choice : current.choices[option.id];
          return (
            <fieldset key={option.id} data-option={option.id} className="mt-4 min-w-0">
              <legend className="mb-2">
                <span className="text-fg-muted">{option.label}</span> <span className="font-medium">{labelOf(option.id, picked)}</span>
              </legend>
              <div className="isolate flex flex-wrap gap-2">
                {option.choices.map((choice) => {
                  const on = choice.id === picked;
                  const found = match(option.id, choice.id);
                  const sold = found?.stock === 0;
                  return (
                    <label
                      key={choice.id}
                      title={found ? (sold ? words.soldOut : undefined) : words.notWith}
                      className={`relative grid cursor-pointer place-items-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-[var(--select)] ${choice.color ? "size-9 rounded-full" : `min-h-9 min-w-11 rounded-[18px] px-3 py-1.5 [overflow-wrap:anywhere] font-medium transition-colors ${found ? "bg-subtle hover:bg-muted" : "border border-dashed border-[var(--fg-subtle)]"}`}`}
                    >
                      <input type="radio" name={`${uid}-${option.id}`} checked={on} onChange={() => pick(option.id, choice.id)} className="sr-only" />
                      {on && (
                        <motion.span
                          layoutId={`${uid}-${option.id}`}
                          transition={SPRING}
                          style={{ borderRadius: choice.color ? 999 : 18 }}
                          className={`absolute ${choice.color ? "inset-0 border-2" : "-inset-px"} ${choice.color ? (held ? "border-dashed border-fg-muted" : "border-fg") : held ? "border-2 border-dashed border-fg-muted bg-surface" : "bg-inverse"}`}
                        />
                      )}
                      {choice.color ? (
                        <span
                          aria-hidden="true"
                          style={{ background: choice.color }}
                          className={`relative size-[26px] overflow-hidden rounded-full shadow-[inset_0_0_0_1px_rgb(128_128_128/0.45)] transition-opacity ${found ? "" : "opacity-40"}`}
                        />
                      ) : (
                        <span className={`relative transition-colors [overflow-wrap:anywhere] ${on && !held ? "text-inverse-fg" : found && !sold ? "" : "text-fg-muted"}`}>{choice.label}</span>
                      )}
                      {/* Sold out is crossed out, not made has a dashed edge. */}
                      {sold && (
                        <svg viewBox="0 0 36 36" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-[5px] size-[calc(100%-10px)]">
                          {choice.color && <line x1="3" y1="33" x2="33" y2="3" stroke="var(--surface)" strokeWidth="4" vectorEffect="non-scaling-stroke" />}
                          <line x1="3" y1="33" x2="33" y2="3" stroke={on && !choice.color ? "var(--inverse-fg)" : "var(--fg-muted)"} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                        </svg>
                      )}
                      {!found && choice.color && <span aria-hidden="true" className="pointer-events-none absolute inset-[2px] rounded-full border border-dashed border-[var(--fg-subtle)]" />}
                      <span className="sr-only">
                        {choice.color ? choice.label : ""}
                        {found ? (sold ? `, ${words.soldOut}` : "") : `, ${words.notWith}`}
                      </span>
                    </label>
                  );
                })}
              </div>
              <Unfold show={held}>
                <div className="pt-3 pb-1">
                  <div className="rounded-[14px] bg-subtle p-3">
                    <p role="status">{held ? reason : ""}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[nearest, current].map(
                        (variant, index) =>
                          variant && (
                            <button key={index} type="button" onClick={() => settle(variant.id)} className={`${RAISED} text-left`}>
                              {fill(index ? words.stay : words.take, { name: nameOf(variant) })}
                            </button>
                          ),
                      )}
                    </div>
                  </div>
                </div>
              </Unfold>
            </fieldset>
          );
        })}
      </div>
    </MotionConfig>
  );
}

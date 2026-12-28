"use client";

import * as React from "react";
import { ArrowLeft, ArrowUp } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

export interface StarterCard {
  id: string;
  title: string;
  /** What comes out of it, in a few words. */
  hint?: string;
  icon?: React.ReactNode;
  /** The message it writes. Put what people should fill in in square brackets, such as "Plan a walk for [how many] people". */
  prompt: string;
}

export interface StarterCardsProps {
  /** The ideas. Four to six work best. */
  cards: StarterCard[];
  /** Called with the finished text and the card it came from. The cards come back afterwards. Return false to keep the text in place. */
  onSubmit: (text: string, card: StarterCard) => void | false;
  /** The id of the opened card, or null, when you control it. */
  value?: string | null;
  /** The id of the card that starts open. */
  defaultValue?: string | null;
  /** Called with the id of the opened card, or null. */
  onValueChange?: (id: string | null) => void;
  /** The name screen readers read for the group. */
  label?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const SPRING = { type: "spring", stiffness: 380, damping: 36 } as const;
const BLANK = /\[[^[\]]+\]/g;
const blanksIn = (text: string) => [...text.matchAll(BLANK)].map((match) => ({ at: match.index, end: match.index + match[0].length, name: match[0].slice(1, -1) }));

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

export function StarterCards({ cards, onSubmit, value, defaultValue = null, onValueChange, label = "Ideas to start with", className = "" }: StarterCardsProps) {
  const [openId, setOpenId] = useValue<string | null>(value, defaultValue, onValueChange);
  const card = cards.find((entry) => entry.id === openId);
  /* What was typed, by card, so nothing is lost when someone looks at another idea. */
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [said, setSaid] = React.useState("");
  const fieldRef = React.useRef<HTMLTextAreaElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const returnTo = React.useRef<string | null>(null);
  const baseId = React.useId();
  const text = card ? (drafts[card.id] ?? card.prompt) : "";
  const blanks = blanksIn(text);

  const select = (from: number) => {
    const field = fieldRef.current;
    if (!field) return false;
    const next = blanksIn(field.value).find((blank) => blank.at >= from);
    if (next) field.setSelectionRange(next.at, next.end);
    return Boolean(next);
  };
  const cardId = card?.id;
  React.useEffect(() => {
    const field = fieldRef.current;
    if (cardId && field) {
      field.focus({ preventScroll: true });
      if (!select(0)) field.setSelectionRange(field.value.length, field.value.length);
    } else if (returnTo.current) {
      rootRef.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(returnTo.current)}"]`)?.focus({ preventScroll: true });
      returnTo.current = null;
    }
  }, [cardId]);

  const close = () => {
    returnTo.current = openId;
    setOpenId(null);
  };
  const send = () => {
    if (!card || !text.trim()) return;
    if (blanks.length) {
      /* Shows what is still missing instead of refusing without a word. */
      setSaid(`Still to fill in: ${blanks[0].name}`);
      fieldRef.current?.focus();
      select(0);
      return;
    }
    if (onSubmit(text.trim(), card) === false) return;
    setSaid("Sent");
    setDrafts({ ...drafts, [card.id]: card.prompt });
    close();
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    const field = event.currentTarget;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    } else if (event.key === "Tab" && !event.shiftKey && select(field.selectionEnd)) {
      /* Only while there is a blank ahead. After the last one Tab leaves the field as usual. */
      event.preventDefault();
    }
  };

  const ready = Boolean(card) && blanks.length === 0 && text.trim() !== "";
  const appear = "motion-safe:transition-opacity motion-safe:delay-100 motion-safe:duration-300 motion-safe:starting:opacity-0";

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      <div ref={rootRef} role="group" aria-label={label} className={`@container w-full min-w-0 text-left text-fg ${className}`}>
        {/* The layout keeps its height, so the page below does not jump while a card is open. */}
        <div className="relative grid">
          <ul inert={Boolean(card)} className="grid grid-cols-1 gap-2 [grid-area:1/1] @[250px]:grid-cols-2">
            {cards.map((entry, index) => (
              <li key={entry.id} className="grid min-h-24">
                <button
                  type="button"
                  data-card={entry.id}
                  onClick={() => {
                    setSaid("");
                    setOpenId(entry.id);
                  }}
                  className={`group relative cursor-pointer rounded-[18px] text-left ${FOCUS}`}
                >
                  {entry.id !== card?.id && (
                    <span aria-hidden="true" className={`absolute inset-0 transition-opacity duration-200 ${card ? "opacity-0" : ""}`}>
                      <motion.span layoutId={`${baseId}-${entry.id}`} style={{ borderRadius: 18 }} className="absolute inset-0 bg-surface shadow-[var(--shadow-card)]" />
                    </span>
                  )}
                  <span style={{ transitionDelay: card ? "0ms" : `${index * 30}ms` }} className={`relative flex h-full flex-col justify-between gap-3 p-3.5 transition-opacity duration-200 motion-reduce:transition-none ${card ? "opacity-0" : ""}`}>
                    <span aria-hidden="true" className="text-fg-muted transition-colors group-hover:text-select-text motion-safe:transition-[color,translate] motion-safe:duration-200 motion-safe:group-hover:-translate-y-0.5 [&_svg]:size-[18px]">
                      {entry.icon}
                    </span>
                    <span>
                      <span className="block text-[14px] font-medium leading-5 [overflow-wrap:anywhere]">{entry.title}</span>
                      {entry.hint && <span className="block text-[12px] leading-4 text-fg-muted [overflow-wrap:anywhere]">{entry.hint}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {card && (
            <form
              key={card.id}
              onSubmit={(event) => {
                event.preventDefault();
                send();
              }}
              className="relative z-10 flex min-h-[200px] flex-col self-start rounded-[22px] [grid-area:1/1] has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select/40"
            >
              <motion.span layoutId={`${baseId}-${card.id}`} aria-hidden="true" style={{ borderRadius: 22 }} className="absolute inset-0 bg-surface shadow-[var(--shadow-card)]" />
              <div className={`relative flex min-h-0 flex-1 flex-col p-2 ${appear}`}>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Back to the ideas" onClick={close} className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`}>
                    <ArrowLeft aria-hidden="true" className="size-4" />
                  </button>
                  <span className="min-w-0 text-[13px] text-fg-muted [overflow-wrap:anywhere]">{card.title}</span>
                </div>
                {/* The copy behind the field sets its height and colors the blanks. */}
                <div className="relative mx-2 my-2 flex-1 text-[16px] leading-6 [overflow-wrap:anywhere]">
                  <div aria-hidden="true" className="min-h-12 whitespace-pre-wrap text-transparent">
                    {blanks.map((blank, index) => (
                      <React.Fragment key={index}>
                        {text.slice(index ? blanks[index - 1].end : 0, blank.at)}
                        <mark className="rounded-[6px] bg-select-soft text-transparent shadow-[0_0_0_2px_var(--select-soft)]">{text.slice(blank.at, blank.end)}</mark>
                      </React.Fragment>
                    ))}
                    {text.slice(blanks[blanks.length - 1]?.end ?? 0) + "\u200b"}
                  </div>
                  <textarea
                    ref={fieldRef}
                    aria-label={`Message: ${card.title}`}
                    aria-describedby={`${baseId}-left`}
                    value={text}
                    onChange={(event) => {
                      setSaid("");
                      setDrafts({ ...drafts, [card.id]: event.target.value });
                    }}
                    onKeyDown={handleKeyDown}
                    onClick={(event) => {
                      /* One press inside a blank takes all of it, so typing replaces it. */
                      const field = event.currentTarget;
                      const hit = blanks.find((blank) => field.selectionStart > blank.at && field.selectionStart < blank.end);
                      if (hit && field.selectionStart === field.selectionEnd) field.setSelectionRange(hit.at, hit.end);
                    }}
                    className="absolute inset-0 size-full resize-none overflow-hidden bg-transparent p-0 text-fg outline-none"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 pl-2">
                  <p id={`${baseId}-left`} className={`min-w-0 text-[12px] leading-4 transition-colors ${said ? "text-danger-text" : "text-fg-muted"}`}>
                    {blanks.length ? said || `${blanks.length} ${blanks.length === 1 ? "thing" : "things"} to fill in` : ready ? "Ready to send" : "Write a message"}
                  </p>
                  <button
                    type="submit"
                    aria-label="Send"
                    aria-disabled={!ready}
                    className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-full motion-safe:transition-[scale,background-color,color] motion-safe:duration-200 motion-safe:active:scale-[0.94] ${FOCUS} ${ready ? "bg-[image:var(--grad-primary)] text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)]" : "bg-muted text-fg-muted"}`}
                  >
                    <ArrowUp aria-hidden="true" className="size-[18px]" />
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
        <p role="status" className="sr-only">
          {said}
        </p>
      </div>
    </MotionConfig>
  );
}

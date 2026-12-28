"use client";

import * as React from "react";
import { Link2, Search, X } from "lucide-react";

export interface FaqListItem {
  id: string;
  question: string;
  answer: React.ReactNode;
  /** The answer as plain text, for the search, when the answer is more than text. */
  text?: string;
  /** Other words people use for it, such as "fine, fee, late". They are searched but not shown. */
  keywords?: string;
}

export interface FaqListProps {
  /** The questions, the most asked first. */
  items: FaqListItem[];
  /** Lets several answers stay open. Otherwise the open one closes when another opens. */
  multiple?: boolean;
  /** The ids of the open answers, when you control them. */
  value?: string[];
  /** The ids of the answers that start open. */
  defaultValue?: string[];
  /** Called with the ids of the open answers. */
  onValueChange?: (ids: string[]) => void;
  /** Called when someone says whether an answer helped. Return a promise that fails and they can try again. Without it, nobody is asked. */
  onFeedback?: (id: string, helped: boolean) => void | Promise<void>;
  /** Called with the words someone typed when no answer fits them. Without it, there is no button for that. */
  onAsk?: (words: string) => void;
  /** Comes before the id of an item in its address, such as #faq-parking. */
  hashPrefix?: string;
  /** The level of the questions as headings, so they fit the rest of the page. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** What the search field says while it is empty. */
  placeholder?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const EASE = "motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
const NONE: string[] = [];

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

/** Lower case and without accents, letter by letter, so places in the text stay the same. */
const plain = (text: string) => Array.from(text, (char) => char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().slice(0, char.length).padEnd(char.length)).join("");
const wordsIn = (query: string) => plain(query.normalize("NFC")).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Finds words that begin with what was typed, so "car" finds "card" but not "scar". */
const finder = (words: string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...words].sort((a, b) => b.length - a.length).join("|")})`, "gu");
const has = (text: string, word: string) => finder([word]).test(text);

function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return text;
  const hits = [...plain(text).matchAll(finder(words))].map((match) => ({ at: match.index, end: match.index + match[0].length }));
  return (
    <>
      {hits.map((hit, index) => (
        <React.Fragment key={hit.at}>
          {text.slice(index ? hits[index - 1].end : 0, hit.at)}
          <mark className="rounded-[4px] bg-select-soft text-select-text shadow-[0_0_0_1.5px_var(--select-soft)]">{text.slice(hit.at, hit.end)}</mark>
        </React.Fragment>
      ))}
      {text.slice(hits[hits.length - 1]?.end ?? 0)}
    </>
  );
}

/** Folds to nothing. What is folded cannot be reached. */
function Fold({ open, id, children }: { open: boolean; id?: string; children: React.ReactNode }) {
  return (
    <div id={id} className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300 ${EASE} ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
      <div inert={!open} className={`-mx-0.5 min-h-0 min-w-0 overflow-hidden px-0.5 transition-opacity duration-200 ${open ? "" : "opacity-0"}`}>
        {children}
      </div>
    </div>
  );
}

export function FaqList({ items, multiple = false, value, defaultValue = NONE, onValueChange, onFeedback, onAsk, hashPrefix = "faq-", headingLevel = 3, placeholder = "Search the questions", className = "" }: FaqListProps) {
  const [open, setOpen] = useValue(value, defaultValue, onValueChange);
  const [query, setQuery] = React.useState("");
  /* The answer someone came for through its address. */
  const [arrived, setArrived] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState<string | null>(null);
  /* What happened last, for screen readers. */
  const [said, setSaid] = React.useState("");
  const [votes, setVotes] = React.useState<Record<string, { helped: boolean; state: "sending" | "sent" | "failed" }>>({});
  const rootRef = React.useRef<HTMLDivElement>(null);
  const fieldRef = React.useRef<HTMLInputElement>(null);
  const baseId = React.useId();
  const Heading = `h${headingLevel}` as const;

  const words = wordsIn(query);
  const rows = items.map((item) => {
    const answer = item.text ?? (typeof item.answer === "string" ? item.answer : "");
    const question = plain(item.question);
    const all = `${question} ${plain(answer)} ${plain(item.keywords ?? "")}`;
    const missing = words.filter((word) => !has(question, word));
    /* The sentence of the answer that says most about the words the question does not have. */
    const best = missing.length
      ? (answer.match(/[^.!?]+[.!?]*/g) ?? []).map((text) => ({ text: text.trim(), hits: missing.filter((word) => has(plain(text), word)).length })).reduce((a, b) => (b.hits > a.hits ? b : a), { text: "", hits: 0 })
      : null;
    return { item, fits: words.every((word) => has(all, word)), snippet: best?.hits ? best.text : "" };
  });
  const found = rows.filter((row) => row.fits);

  const toggle = (id: string) => setOpen(open.includes(id) ? open.filter((other) => other !== id) : multiple ? [...open, id] : [id]);
  const headOf = (id: string) => rootRef.current?.querySelector<HTMLElement>(`[data-faq="${CSS.escape(id)}"]`);

  /* An address with the name of an answer opens it, also when the page is already there. */
  const arriveRef = React.useRef<() => void>(() => undefined);
  React.useLayoutEffect(() => {
    arriveRef.current = () => {
      const item = items.find((entry) => [hashPrefix + entry.id, encodeURIComponent(hashPrefix + entry.id)].includes(location.hash.slice(1)));
      if (!item) return;
      setQuery("");
      if (!open.includes(item.id)) setOpen(multiple ? [...open, item.id] : [item.id]);
      setArrived(item.id);
      headOf(item.id)?.focus({ preventScroll: true });
    };
  });
  React.useEffect(() => {
    const arrive = () => arriveRef.current();
    const timer = setTimeout(arrive, 0);
    window.addEventListener("hashchange", arrive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", arrive);
    };
  }, []);
  React.useEffect(() => {
    if (!arrived) return;
    /* After the other answer has folded, so the place is right. */
    const scroll = setTimeout(() => headOf(arrived)?.closest("li")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 340);
    const fade = setTimeout(() => setArrived(null), 2600);
    return () => {
      clearTimeout(scroll);
      clearTimeout(fade);
    };
  }, [arrived]);
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const vote = async (id: string, helped: boolean) => {
    if (votes[id]?.state === "sending") return;
    const save = (state: "sending" | "sent" | "failed") => setVotes((before) => ({ ...before, [id]: { helped, state } }));
    save("sending");
    setSaid("");
    try {
      await onFeedback?.(id, helped);
      save("sent");
      setSaid("Thanks for telling us");
    } catch {
      save("failed");
      setSaid("That did not go through. Try again?");
    }
  };
  const clear = () => {
    setQuery("");
    fieldRef.current?.focus();
  };
  const walk = (event: React.KeyboardEvent) => {
    const heads = [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-faq]") ?? [])].filter((head) => !head.closest("[inert]"));
    const here = heads.indexOf(event.target as HTMLElement);
    const next = { ArrowDown: here + 1, ArrowUp: here - 1, Home: 0, End: heads.length - 1 }[event.key];
    if (here < 0 || next === undefined) return;
    event.preventDefault();
    if (next < 0) fieldRef.current?.focus();
    else heads[Math.min(heads.length - 1, next)].focus();
  };

  return (
    <div ref={rootRef} onKeyDown={walk} className={`w-full min-w-0 text-left text-[14px] leading-5 text-fg ${className}`}>
      <div role="search" className="relative mb-2">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3 size-4 text-fg-subtle" />
        <input
          ref={fieldRef}
          type="text"
          inputMode="search"
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSaid("");
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              setQuery("");
            } else if (event.key === "ArrowDown" && found.length) {
              event.preventDefault();
              headOf(found[0].item.id)?.focus();
            } else if (event.key === "Enter" && words.length && found.length) {
              /* Straight to the first answer that fits. */
              event.preventDefault();
              if (!open.includes(found[0].item.id)) toggle(found[0].item.id);
              headOf(found[0].item.id)?.focus();
            }
          }}
          className={`h-10 w-full rounded-full bg-subtle pl-10 pr-10 text-[14px] outline-none placeholder:text-fg-subtle ${FOCUS}`}
        />
        {query && (
          <button type="button" aria-label="Clear the search" onClick={clear} className={`absolute right-1 top-1 grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-[color,background-color,opacity] hover:bg-muted hover:text-fg starting:opacity-0 ${FOCUS}`}>
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>

      <ul>
        {rows.map(({ item, fits, snippet }, index) => {
          const spread = open.includes(item.id);
          const mine = votes[item.id];
          const anchor = hashPrefix + item.id;
          return (
            <li key={item.id} id={anchor} className="scroll-my-6">
              <Fold open={fits}>
                <div className={`my-0.5 rounded-[16px] transition-[background-color,box-shadow] duration-300 ${spread ? "bg-subtle" : "hover:bg-fg/[0.04]"} ${arrived === item.id ? "shadow-[inset_0_0_0_2px_var(--select)]" : "shadow-[inset_0_0_0_2px_transparent]"}`}>
                  <Heading className="font-medium">
                    <button type="button" data-faq={item.id} aria-expanded={spread} aria-controls={`${baseId}${index}`} onClick={() => toggle(item.id)} className={`flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-[16px] px-3.5 py-3 text-left ${FOCUS}`}>
                      <span className="min-w-0 flex-1 text-pretty [overflow-wrap:anywhere]">
                        <Marked text={item.question} words={words} />
                      </span>
                      {/* A plus that turns into a minus. */}
                      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" className="mt-0.5 size-4 shrink-0 text-fg-muted">
                        <path d="M3 8h10" />
                        <path d="M8 3v10" className={`origin-center motion-safe:transition-transform motion-safe:duration-300 ${spread ? "scale-y-0" : ""}`} />
                      </svg>
                    </button>
                  </Heading>
                  <Fold open={Boolean(snippet) && !spread}>
                    <p className="px-3.5 pb-3 text-[13px] leading-5 text-fg-muted [overflow-wrap:anywhere]">
                      <Marked text={snippet} words={words} />
                    </p>
                  </Fold>
                  <Fold open={spread} id={`${baseId}${index}`}>
                    <div className="px-3.5 pb-3">
                      <div className="text-pretty pr-7 leading-[22px] text-fg-muted [overflow-wrap:anywhere]">{typeof item.answer === "string" ? <Marked text={item.answer} words={words} /> : item.answer}</div>
                      <div className="mt-2.5 flex min-h-8 flex-wrap items-center gap-1 text-[13px]">
                        {onFeedback && (
                          <div role="group" aria-label="Did this help?" className="flex flex-wrap items-center gap-1">
                            <span className={`mr-1 ${mine?.state === "failed" ? "text-danger-text" : "text-fg-muted"}`}>
                              {mine?.state === "failed" ? "That did not go through. Try again?" : mine?.state === "sent" ? "Thanks for telling us" : "Did this help?"}
                            </span>
                            {[true, false].map((helped) => {
                              const picked = mine?.helped === helped && mine.state !== "failed";
                              return (
                                <button key={String(helped)} type="button" aria-pressed={picked} aria-disabled={mine?.state === "sending"} onClick={() => vote(item.id, helped)} className={`h-8 cursor-pointer rounded-full px-3 font-medium transition-colors motion-safe:active:scale-[0.97] ${FOCUS} ${picked ? "bg-select-soft text-select-text" : "bg-fg/[0.06] hover:bg-fg/10"}`}>
                                  {helped ? "Yes" : "No"}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <a
                          href={`#${encodeURIComponent(anchor)}`}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                            event.preventDefault();
                            history.replaceState(history.state, "", `#${encodeURIComponent(anchor)}`);
                            navigator.clipboard?.writeText(location.href).then(
                              () => setCopied(item.id),
                              () => setCopied(null),
                            );
                          }}
                          className={`ml-auto flex h-8 items-center gap-1.5 rounded-full px-2.5 transition-colors ${copied === item.id ? "text-success-text" : "text-fg-muted hover:text-fg"} ${FOCUS}`}
                        >
                          {copied === item.id ? <DrawnCheck className="size-4" /> : <Link2 aria-hidden="true" className="size-4" />}
                          <span aria-live="polite">{copied === item.id ? "Copied" : "Copy link"}</span>
                        </a>
                      </div>
                    </div>
                  </Fold>
                </div>
              </Fold>
            </li>
          );
        })}
      </ul>

      <Fold open={found.length === 0}>
        <div className="flex flex-wrap items-center gap-3 px-3.5 py-3">
          <p className="min-w-0 flex-1 basis-40 text-fg-muted [overflow-wrap:anywhere]">{items.length ? "No answer has these words yet." : "No questions yet"}</p>
          {onAsk && items.length > 0 && (
            <button type="button" onClick={() => onAsk(query.trim())} className={`h-9 cursor-pointer rounded-full bg-[image:var(--grad-primary)] px-4 text-[13px] font-medium text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)] motion-safe:active:scale-[0.97] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] ${FOCUS}`}>
              Ask us this
            </button>
          )}
        </div>
      </Fold>
      <p role="status" className="sr-only">
        {said || (words.length > 0 && `${found.length} of ${items.length} questions fit`)}
      </p>
    </div>
  );
}

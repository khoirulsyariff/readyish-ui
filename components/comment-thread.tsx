"use client";

import * as React from "react";
import { ArrowUp, ChevronDown, Pencil } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export interface ThreadPerson {
  id: string;
  name: string;
  /** The address of a picture. Without it, the first letters of the name are shown. */
  image?: string;
}

export interface ThreadComment {
  id: string;
  /** The id of the person who wrote it. */
  from: string;
  /** What it says. "@" and a full name mentions that person. */
  text: string;
  /** When it was written, in local time, such as "2026-03-11T09:30". */
  at: string;
  /** Set once the text was changed afterwards. */
  edited?: boolean;
}

export interface CommentThreadLanguage {
  /** The twelve months, January first. */
  months?: readonly string[];
  /** Short months. Without them, the first three letters. */
  monthsShort?: readonly string[];
  /** Whether the day or the month is written first. Without it, the day. */
  order?: "day" | "month";
  /** Other words, such as { resolve: "Selesai" }. WORDS below lists them all, and parts in braces are filled in. */
  words?: Partial<Record<keyof typeof WORDS, string>>;
}

export interface CommentThreadProps {
  /** Everyone who can write here or be mentioned, with you. */
  people: ThreadPerson[];
  /** Your id. */
  me: string;
  /** The comments, oldest first, when you control them. */
  comments?: ThreadComment[];
  /** The comments it starts with. */
  defaultComments?: ThreadComment[];
  /** Called with all comments after you wrote or changed one, and again when that is taken back. */
  onCommentsChange?: (comments: ThreadComment[]) => void;
  /** The id of the person who resolved the thread, or null while it is open, when you control it. */
  resolvedBy?: string | null;
  /** Who resolved it at the start, or null. */
  defaultResolvedBy?: string | null;
  /** Called with your id when you resolve the thread, and with null when you open it again. */
  onResolvedByChange?: (id: string | null) => void;
  /** Saves a new comment, with the ids of everyone mentioned. Return false or throw to take it back. */
  onSend?: (comment: ThreadComment, mentions: string[]) => void | false | Promise<unknown>;
  /** Saves a changed comment. Return false or throw to take it back. */
  onEdit?: (comment: ThreadComment) => void | false | Promise<unknown>;
  /** Saves that the thread was resolved or opened again. Return false or throw to take it back. */
  onResolve?: (resolved: boolean) => void | false | Promise<unknown>;
  /** The words the thread is about. */
  about?: string;
  /** Called when someone presses those words, so you can go to the place. */
  onAboutOpen?: () => void;
  /** The ids of people who are writing right now. */
  typing?: string[];
  /** The present, in local time, such as "2026-03-11T13:20". Without it, comments show their day. */
  now?: string;
  /** The heading. */
  title?: string;
  /** Names and other words in another language. Leave it out for English. */
  language?: CommentThreadLanguage;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const FOLD = "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-[400ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
const NO_COMMENTS: ThreadComment[] = [];
const WORDS = {
  you: "You",
  someone: "Someone",
  oneComment: "1 comment",
  comments: "{count} comments",
  empty: "Nobody has written yet. Start the conversation.",
  about: "Go to “{text}”",
  resolve: "Resolve",
  reopen: "Open again",
  resolvedBy: "Resolved by {name}",
  resolvedByYou: "Resolved by you",
  reopened: "The thread is open again.",
  edited: "edited",
  edit: "Change your comment",
  editField: "Your comment",
  save: "Save",
  cancel: "Cancel",
  reply: "Write a reply",
  replyReopen: "Reply and open it again",
  send: "Send",
  mention: "Mention",
  isTyping: "{name} is writing",
  areTyping: "{count} people are writing",
  oneWaiting: "1 new comment",
  waiting: "{count} new comments",
  wrote: "{name} wrote: {text}",
  sent: "Sent.",
  saved: "Saved.",
  notSent: "Your comment could not be sent. It is back in the field.",
  notSaved: "Your change could not be saved.",
  notResolved: "That could not be saved, so the thread is as it was.",
  justNow: "just now",
  minutesAgo: "{count} min ago",
  hoursAgo: "{count} h ago",
  dayAgo: "yesterday",
  daysAgo: "{count} days ago",
};
const ENGLISH: CommentThreadLanguage = {};

/** Fills in the parts in braces. */
const fill = (text: string, parts: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, part: string) => String(parts[part] ?? ""));
/* Times are plain local text and all read the same way, so no time zone moves them. */
const minutesOf = (time: string) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(time) ? time : `${time.length > 10 ? time : `${time.slice(0, 10)}T00:00`}Z`) / 60_000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shorten = (names: readonly string[]) => names.map((name) => [...name].slice(0, 3).join(""));
/** Writes a day by hand, because servers and browsers do not always write it the same way. */
const writeDay = (day: string, { months = MONTHS, monthsShort = shorten(months), order = "day" }: CommentThreadLanguage) => {
  const at = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(at.getTime())) return "";
  const [date, month] = [at.getUTCDate(), monthsShort[at.getUTCMonth()]];
  return order === "day" ? `${date} ${month}` : `${month} ${date}`;
};
/** How long ago it was. Without the present, or after a week, the day itself. */
function writeAgo(at: string, now: string | undefined, language: CommentThreadLanguage) {
  const words = { ...WORDS, ...language.words };
  const past = now ? Math.floor(minutesOf(now) - minutesOf(at)) : NaN;
  if (!(past < 10_080)) return writeDay(at, language);
  if (past < 1) return words.justNow;
  if (past < 60) return fill(words.minutesAgo, { count: past });
  if (past < 1440) return fill(words.hoursAgo, { count: Math.floor(past / 60) });
  return past < 2880 ? words.dayAgo : fill(words.daysAgo, { count: Math.floor(past / 1440) });
}
/** The present as plain local text, such as "2026-03-11T13:20". */
const clockNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Waits for a callback. When it says no, with false or an error, this gives back the reason. */
async function reasonOf(ask: () => unknown, otherwise: string) {
  try {
    return (await ask()) === false ? otherwise : undefined;
  } catch (error) {
    return error instanceof Error && error.message ? error.message : otherwise;
  }
}

/** Keeps its own value unless the parent passes one. A change always starts from the newest value, so it never undoes what others did meanwhile. */
function useShared<T>(controlled: T | undefined, initial: T, onChange?: (value: T) => void) {
  const [own, setOwn] = React.useState(initial);
  const value = controlled === undefined ? own : controlled;
  const latest = React.useRef({ value, onChange, held: controlled !== undefined });
  React.useLayoutEffect(() => {
    latest.current = { value, onChange, held: controlled !== undefined };
  });
  const change = React.useCallback((step: (now: T) => T) => {
    const now = latest.current;
    const next = step(now.value);
    if (next === now.value) return;
    now.value = next;
    if (!now.held) setOwn(next);
    now.onChange?.(next);
  }, []);
  return [value, change] as const;
}

/** True while the pointer or the focus is inside, so nothing has to move away under it. */
function useBusy(onFree: () => void) {
  const [busy, setBusy] = React.useState(false);
  const free = () => {
    setBusy(false);
    onFree();
  };
  const watch = {
    onPointerEnter: () => setBusy(true),
    onPointerLeave: (event: React.PointerEvent) => {
      if (!event.currentTarget.contains(document.activeElement)) free();
    },
    onFocus: () => setBusy(true),
    onBlur: (event: React.FocusEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null) && !event.currentTarget.matches(":hover")) free();
    },
  };
  return [busy, watch] as const;
}

const TONES = ["var(--series-1)", "var(--series-2)", "var(--warning)", "color-mix(in oklab, var(--series-1), var(--danger))", "color-mix(in oklab, var(--series-1), var(--series-2))"];
const toneOf = (id: string) => TONES[[...id].reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0) % TONES.length];

function Face({ person, size = "size-7 text-[11px]" }: { person: { id: string; name: string; image?: string }; size?: string }) {
  const letters = person.name.split(/\s+/).map((part) => [...part][0] ?? "").filter((_, index, all) => index === 0 || index === all.length - 1).join("");
  const tone = toneOf(person.id);
  return (
    <span aria-hidden="true" style={{ background: `color-mix(in oklab, ${tone} 20%, var(--surface))`, color: `color-mix(in oklab, ${tone} 60%, var(--fg))` }} className={`grid shrink-0 select-none place-items-center overflow-hidden rounded-full font-medium leading-none ${size}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {person.image ? <img src={person.image} alt="" draggable={false} className="size-full object-cover" /> : letters.toUpperCase()}
    </span>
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

/** The text cut at every mention, longest names first, so "Ida Marsh" wins over "Ida". */
function cutMentions(text: string, people: ThreadPerson[]) {
  const names = people.map((person) => person.name).filter(Boolean).sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return names.length ? text.split(new RegExp(`(@(?:${names.join("|")}))(?![\\p{L}\\p{N}])`, "u")) : [text];
}

interface FieldProps {
  label: string;
  placeholder?: string;
  value: string;
  people: ThreadPerson[];
  mentionLabel: string;
  onChange: (text: string) => void;
  onEnter: () => void;
  onEscape?: () => void;
  autoFocus?: boolean;
  ref?: React.Ref<HTMLTextAreaElement>;
}

/** A text field that grows, and offers names after an "@". */
function Field({ label, placeholder, value, people, mentionLabel, onChange, onEnter, onEscape, autoFocus, ref }: FieldProps) {
  const [call, setCall] = React.useState<{ from: number; to: number; words: string } | null>(null);
  const [active, setActive] = React.useState(0);
  const id = React.useId();
  const found = call ? people.filter((person) => person.name.toLowerCase().split(/\s+/).some((part) => part.startsWith(call.words)) || person.name.toLowerCase().startsWith(call.words)).slice(0, 5) : [];
  const at = Math.min(active, found.length - 1);

  const look = (field: HTMLTextAreaElement) => {
    const before = field.value.slice(0, field.selectionStart);
    const match = field.selectionStart === field.selectionEnd ? before.match(/(?:^|\s)@([^\s@]*)$/) : null;
    setCall(match ? { from: before.length - match[1].length - 1, to: before.length, words: match[1].toLowerCase() } : null);
    setActive(0);
  };
  const pick = (field: HTMLTextAreaElement | null, person: ThreadPerson) => {
    if (!call || !field) return;
    const caret = call.from + person.name.length + 2;
    onChange(`${value.slice(0, call.from)}@${person.name} ${value.slice(call.to).replace(/^ /, "")}`);
    setCall(null);
    requestAnimationFrame(() => {
      field.focus({ preventScroll: true });
      field.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="relative min-w-0 flex-1 text-[13px] leading-5">
      <div aria-hidden="true" className="invisible max-h-[120px] min-h-5 overflow-hidden whitespace-pre-wrap [overflow-wrap:anywhere]">
        {`${value}\u200b`}
      </div>
      <textarea
        ref={ref}
        id={`${id}-field`}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={found.length ? `${id}-list` : undefined}
        aria-activedescendant={found.length ? `${id}-${at}` : undefined}
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        onFocus={(event) => {
          if (autoFocus) event.currentTarget.setSelectionRange(value.length, value.length);
        }}
        onChange={(event) => {
          onChange(event.target.value);
          look(event.target);
        }}
        onBlur={() => setCall(null)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (found.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            setActive((at + (event.key === "ArrowDown" ? 1 : -1) + found.length) % found.length);
          } else if (found.length && (event.key === "Enter" || event.key === "Tab")) {
            event.preventDefault();
            pick(event.currentTarget, found[at]);
          } else if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onEnter();
          } else if (event.key === "Escape" && (call || onEscape)) {
            event.stopPropagation();
            if (call) setCall(null);
            else onEscape?.();
          }
        }}
        className="absolute inset-0 size-full resize-none bg-transparent outline-none [overflow-wrap:anywhere] [scrollbar-width:none] placeholder:text-fg-muted"
      />
      {found.length > 0 && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={mentionLabel}
          className="absolute -left-2 bottom-[calc(100%+10px)] z-20 w-60 max-w-[calc(100%+16px)] rounded-[14px] p-1 shadow-[var(--shadow-overlay)] [background:linear-gradient(var(--raised),var(--raised))_var(--bg)] motion-safe:transition-[opacity,translate] motion-safe:duration-150 motion-safe:starting:translate-y-1 motion-safe:starting:opacity-0"
        >
          {found.map((person, index) => (
            <li
              key={person.id}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === at}
              onPointerMove={() => setActive(index)}
              onPointerDown={(event) => {
                event.preventDefault();
                pick(document.getElementById(`${id}-field`) as HTMLTextAreaElement | null, person);
              }}
              className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-[10px] px-2 transition-colors ${index === at ? "bg-muted" : ""}`}
            >
              <Face person={person} size="size-6 text-[11px]" />
              <span className="min-w-0 truncate">{person.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CommentThread({
  people,
  me,
  comments,
  defaultComments = NO_COMMENTS,
  onCommentsChange,
  resolvedBy,
  defaultResolvedBy = null,
  onResolvedByChange,
  onSend,
  onEdit,
  onResolve,
  about,
  onAboutOpen,
  typing,
  now,
  title = "Comments",
  language = ENGLISH,
  className = "",
}: CommentThreadProps) {
  const words = { ...WORDS, ...language.words };
  const reduced = useReducedMotion();
  const [list, change] = useShared(comments, defaultComments, onCommentsChange);
  const [closer, setCloser] = useShared<string | null>(resolvedBy, defaultResolvedBy, onResolvedByChange);
  const [draft, setDraft] = React.useState("");
  const [editing, setEditing] = React.useState<{ id: string; text: string } | null>(null);
  const [peek, setPeek] = React.useState(false);
  const [waiting, setWaiting] = React.useState<string[]>([]);
  const [sending, setSending] = React.useState<string[]>([]);
  const [problem, setProblem] = React.useState("");
  const [said, setSaid] = React.useState("");
  const [busy, watch] = useBusy(() => setWaiting([]));
  const [known, setKnown] = React.useState(list);
  const [knownCloser, setKnownCloser] = React.useState(closer);
  const rootRef = React.useRef<HTMLElement>(null);
  const fieldRef = React.useRef<HTMLTextAreaElement>(null);
  const nextFocus = React.useRef<string | null>(null);
  const counter = React.useRef(0);
  const baseId = React.useId();

  const personOf = (id: string) => people.find((person) => person.id === id) ?? { id, name: words.someone };
  const nameOf = (id: string) => (id === me ? words.you : personOf(id).name);
  const countOf = (count: number) => (count === 1 ? words.oneComment : fill(words.comments, { count }));

  /* What others wrote. While you are in here it waits below, so the field stays where it is. */
  if (known !== list) {
    setKnown(list);
    const fresh = list.filter((comment) => comment.from !== me && !known.some((old) => old.id === comment.id));
    if (fresh.length) {
      if (busy) setWaiting([...waiting, ...fresh.map((comment) => comment.id)]);
      setSaid(fresh.length === 1 ? fill(words.wrote, { name: nameOf(fresh[0].from), text: fresh[0].text }) : fill(words.waiting, { count: fresh.length }));
    }
  }
  if (knownCloser !== closer) {
    setKnownCloser(closer);
    if (closer && closer !== me) {
      setPeek(busy);
      setSaid(fill(words.resolvedBy, { name: nameOf(closer) }));
    }
  }

  React.useLayoutEffect(() => {
    if (!nextFocus.current) return;
    rootRef.current?.querySelector<HTMLElement>(nextFocus.current)?.focus({ preventScroll: true });
    nextFocus.current = null;
  }, [editing, waiting]);

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    const comment: ThreadComment = { id: `${baseId}-${(counter.current += 1)}`, from: me, text, at: now ?? clockNow() };
    const parts = cutMentions(text, people);
    const closedBy = closer;
    setDraft("");
    setProblem("");
    setWaiting([]);
    setSending((ids) => [...ids, comment.id]);
    change((all) => [...all, comment]);
    if (closedBy) setCloser(() => null);
    const reason = await reasonOf(() => onSend?.(comment, people.filter((person) => parts.includes(`@${person.name}`)).map((person) => person.id)), words.notSent);
    setSending((ids) => ids.filter((id) => id !== comment.id));
    if (!reason) return setSaid(words.sent);
    change((all) => all.filter((item) => item.id !== comment.id));
    if (closedBy) setCloser(() => closedBy);
    /* What was typed in the meantime stays, below the text that comes back. */
    setDraft((newer) => (newer ? `${text}\n${newer}` : text));
    setProblem(reason);
  };
  const stopEditing = (id: string) => {
    nextFocus.current = `[data-edit="${CSS.escape(id)}"]`;
    setEditing(null);
  };
  const save = async () => {
    const before = list.find((comment) => comment.id === editing?.id);
    const text = editing?.text.trim();
    if (!editing || !before || !text) return;
    stopEditing(before.id);
    if (text === before.text) return;
    const after = { ...before, text, edited: true };
    setProblem("");
    change((all) => all.map((comment) => (comment.id === after.id ? after : comment)));
    const reason = await reasonOf(() => onEdit?.(after), words.notSaved);
    if (!reason) return setSaid(words.saved);
    change((all) => all.map((comment) => (comment.id === after.id && comment.text === text ? before : comment)));
    setEditing((other) => other ?? { id: after.id, text });
    setProblem(reason);
  };
  const resolve = async () => {
    const before = closer;
    setProblem("");
    setPeek(false);
    setCloser(() => (before ? null : me));
    setSaid(before ? words.reopened : words.resolvedByYou);
    const reason = await reasonOf(() => onResolve?.(!before), words.notResolved);
    if (!reason) return;
    setCloser(() => before);
    setSaid("");
    setProblem(reason);
  };

  const shown = list.filter((comment) => !waiting.includes(comment.id));
  const writers = (typing ?? []).filter((id) => id !== me);
  const open = !closer || peek;
  const quiet = `h-8 shrink-0 cursor-pointer rounded-full bg-subtle px-3 text-[13px] font-medium transition-colors hover:bg-muted motion-safe:transition-[background-color,scale] motion-safe:active:scale-[0.97] ${FOCUS}`;

  return (
    <section ref={rootRef} aria-label={title} {...watch} className={`w-full min-w-0 rounded-[22px] bg-surface p-4 text-left text-[13px] leading-5 text-fg shadow-[var(--shadow-card)] ${className}`}>
      <div className="flex min-h-8 items-center gap-2">
        {closer ? (
          <button
            key="line"
            type="button"
            aria-expanded={peek}
            aria-controls={`${baseId}-thread`}
            onClick={() => setPeek(!peek)}
            className={`-ml-1 flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] px-1 text-left motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0 ${FOCUS}`}
          >
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success-text">
              <DrawnCheck className="size-3.5" />
            </span>
            <span className="min-w-0">
              <span className="font-medium">{closer === me ? words.resolvedByYou : fill(words.resolvedBy, { name: nameOf(closer) })}</span> <span className="whitespace-nowrap text-fg-muted">{countOf(list.length)}</span>
            </span>
            <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-fg-muted motion-safe:transition-[rotate] motion-safe:duration-300 ${peek ? "rotate-180" : ""}`} />
          </button>
        ) : (
          <h3 key="title" className="min-w-0 flex-1 text-[14px] font-medium motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
            {title} <span className="ml-0.5 font-normal text-fg-muted">{list.length > 0 && <RollingText text={String(list.length)} />}</span>
          </h3>
        )}
        <button type="button" onClick={resolve} className={quiet}>
          {closer ? words.reopen : words.resolve}
        </button>
      </div>

      <div id={`${baseId}-thread`} inert={!open} className={`${FOLD} ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`}>
        {/* The list of names may reach out of the fold while it is open. */}
        <div className={`-mx-1 min-h-0 px-1 ${open ? "overflow-visible" : "overflow-hidden"}`}>
          {about && (
            <button
              type="button"
              aria-label={fill(words.about, { text: about })}
              onClick={onAboutOpen}
              disabled={!onAboutOpen}
              className={`group mt-2 flex min-h-8 w-full gap-2.5 rounded-[10px] py-1.5 pr-2 text-left text-fg-muted transition-colors enabled:cursor-pointer enabled:hover:bg-subtle enabled:hover:text-fg ${FOCUS}`}
            >
              <span aria-hidden="true" className="w-[3px] shrink-0 rounded-full bg-warning" />
              <span className="line-clamp-2 min-w-0">{about}</span>
            </button>
          )}
          {shown.length === 0 && <p className="mt-3 text-fg-muted">{words.empty}</p>}
          <ul className="mt-1">
            <AnimatePresence initial={false}>
              {shown.map((comment) => {
                const own = comment.from === me;
                const edited = editing?.id === comment.id ? editing : null;
                return (
                  <motion.li
                    key={comment.id}
                    data-comment={comment.id}
                    tabIndex={-1}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
                    exit={{ height: 0, opacity: 0, overflow: "hidden" }}
                    transition={reduced ? { duration: 0 } : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className={`overflow-hidden rounded-[12px] ${FOCUS}`}
                  >
                    <div className="flex gap-2.5 pt-3">
                      <Face person={personOf(comment.from)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex min-h-7 items-center gap-1.5">
                          <p className="min-w-0 flex-1">
                            <span className="font-medium">{nameOf(comment.from)}</span>{" "}
                            <span className="text-[12px] text-fg-subtle">
                              {writeAgo(comment.at, now, language)}
                              {comment.edited && `, ${words.edited}`}
                            </span>
                          </p>
                          {own && !edited && !sending.includes(comment.id) && (
                            <button type="button" data-edit={comment.id} aria-label={words.edit} title={words.edit} onClick={() => setEditing({ id: comment.id, text: comment.text })} className={`grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-fg-subtle transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`}>
                              <Pencil aria-hidden="true" className="size-3.5" />
                            </button>
                          )}
                        </div>
                        {edited ? (
                          <div className="mt-1 motion-safe:transition-opacity motion-safe:duration-200 motion-safe:starting:opacity-0">
                            <div className="rounded-[14px] bg-subtle px-3 py-2 has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select">
                              <Field label={words.editField} mentionLabel={words.mention} value={edited.text} people={people} autoFocus onChange={(text) => setEditing({ id: comment.id, text })} onEnter={save} onEscape={() => stopEditing(comment.id)} />
                            </div>
                            <div className="mt-2 flex justify-end gap-2">
                              <button type="button" onClick={() => stopEditing(comment.id)} className={quiet}>
                                {words.cancel}
                              </button>
                              <button type="button" aria-disabled={!edited.text.trim()} onClick={save} className={`h-8 cursor-pointer rounded-full bg-[image:var(--grad-primary)] px-3.5 text-[13px] font-medium text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)] aria-disabled:opacity-50 motion-safe:transition-[scale,opacity] motion-safe:active:scale-[0.97] ${FOCUS}`}>
                                {words.save}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className={`whitespace-pre-wrap transition-opacity duration-300 [overflow-wrap:anywhere] ${sending.includes(comment.id) ? "opacity-60" : ""}`}>
                            {cutMentions(comment.text, people).map((part, index) =>
                              index % 2 ? (
                                <span key={index} className="rounded-[5px] bg-select-soft px-0.5 font-medium text-select-text">
                                  {part}
                                </span>
                              ) : (
                                part
                              ),
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          {/* This line is always here, so nothing moves when somebody starts to write. */}
          <div className="mt-1 flex h-8 items-center gap-2 text-[12px] text-fg-muted">
            {waiting.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  nextFocus.current = `[data-comment="${CSS.escape(waiting[0])}"]`;
                  setWaiting([]);
                }}
                className={`flex h-7 cursor-pointer items-center rounded-full bg-select-soft px-3 font-medium text-select-text motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:starting:translate-y-1 motion-safe:starting:opacity-0 ${FOCUS}`}
              >
                <RollingText text={waiting.length === 1 ? words.oneWaiting : fill(words.waiting, { count: waiting.length })} />
              </button>
            ) : (
              writers.length > 0 && (
                <span className="flex min-w-0 items-center gap-2 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                  <span className="flex -space-x-1.5">
                    {writers.slice(0, 3).map((id) => (
                      <Face key={id} person={personOf(id)} size="size-5 text-[11px]" />
                    ))}
                  </span>
                  <span className="min-w-0 truncate">{writers.length === 1 ? fill(words.isTyping, { name: nameOf(writers[0]) }) : fill(words.areTyping, { count: writers.length })}</span>
                  <span aria-hidden="true" className="flex gap-[3px]">
                    <style href="comment-thread-dot" precedence="default">{`@keyframes comment-thread-dot{0%,60%,100%{transform:none;opacity:.4}30%{transform:translateY(-3px);opacity:1}}`}</style>
                    {[0, 1, 2].map((dot) => (
                      <span key={dot} style={{ animationDelay: `${dot * 140}ms` }} className="size-1 rounded-full bg-current motion-safe:animate-[comment-thread-dot_1.2s_ease-in-out_infinite]" />
                    ))}
                  </span>
                </span>
              )
            )}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
              fieldRef.current?.focus({ preventScroll: true });
            }}
            className="flex items-end gap-1 rounded-[20px] bg-subtle p-1 pl-3.5 has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select"
          >
            <div className="flex min-w-0 flex-1 py-2">
              <Field ref={fieldRef} label={closer ? words.replyReopen : words.reply} placeholder={closer ? words.replyReopen : words.reply} mentionLabel={words.mention} value={draft} people={people.filter((person) => person.id !== me)} onChange={setDraft} onEnter={send} />
            </div>
            <button type="submit" aria-label={words.send} aria-disabled={!draft.trim()} className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-full motion-safe:transition-[scale,background-color,color] motion-safe:active:scale-[0.94] ${FOCUS} ${draft.trim() ? "bg-[image:var(--grad-primary)] text-[var(--inverse-fg)]" : "bg-muted text-fg-muted"}`}>
              <ArrowUp aria-hidden="true" className="size-[18px]" />
            </button>
          </form>
        </div>
      </div>
      <p role="status">
        {problem && <span className="mt-2 block text-[12px] leading-[18px] text-danger-text motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">{problem}</span>}
        <span className="sr-only">{said}</span>
      </p>
    </section>
  );
}

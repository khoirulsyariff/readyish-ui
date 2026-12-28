"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";

export type ToastStackTone = "neutral" | "success" | "warning" | "danger" | "busy";
export type ToastStackPlace = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";

export interface ToastStackMessage {
  /** Give it a name to change or replace it later. */
  id?: string;
  /** What happened, in a few words. */
  title: string;
  /** A second line with more about it. */
  description?: string;
  /** The mood. "busy" shows that something is still running. */
  tone?: ToastStackTone;
  /** One button. The message leaves once it is pressed. */
  action?: { label: string; onClick: () => void };
  /** How long it stays on top, in milliseconds. Problems and running tasks stay until you change or close them. */
  duration?: number;
}

type Answer<T> = string | ((value: T) => string | Omit<ToastStackMessage, "id">);

interface Entry extends ToastStackMessage {
  id: string;
  tone: ToastStackTone;
  count: number;
  round: number;
}

interface Snapshot {
  list: Entry[];
  said: string;
}

export interface ToastStackStore {
  /** Shows a message and returns its id. The same message again counts up. */
  show: (message: ToastStackMessage) => string;
  /** Changes a message in place. */
  update: (id: string, change: Partial<Omit<ToastStackMessage, "id">>) => void;
  /** Takes one message away, or all of them. */
  dismiss: (id?: string) => void;
  /** Shows a running task that turns into its result in the same place. Returns your promise. */
  run: <T>(task: Promise<T>, words: { busy: string; done: Answer<T>; failed: Answer<unknown> }) => Promise<T>;
  subscribe: (listener: () => void) => () => void;
  read: () => Snapshot;
}

export interface ToastStackProps {
  /** Where the messages come from. Leave it out to use the shared `toasts` of this file, or make your own with createToasts(). */
  store?: ToastStackStore;
  /** The place on the screen. */
  place?: ToastStackPlace;
  /** How many messages are on screen at most. Older ones wait and move up. */
  limit?: number;
  /** How long a message stays on top, in milliseconds. Only the top one counts down, and never while someone reads. */
  duration?: number;
  /** The key that moves focus into the pile from anywhere. */
  hotkey?: string;
  /** Keeps the pile inside its nearest positioned parent instead of the window. */
  contained?: boolean;
  /** The name of the pile for screen readers. */
  label?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const NOTHING: Snapshot = { list: [], said: "" };
const PEEK = 10;
const GAP = 8;
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const ICONS = { neutral: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert, busy: LoaderCircle };
const INKS = { neutral: "text-fg-muted", success: "text-success-text", warning: "text-warning-text", danger: "text-danger-text", busy: "text-select-text motion-safe:animate-spin" };
const PLACES = { left: "left-4", center: "inset-x-0 mx-auto", right: "right-4" };

/** Holds the messages. Call it once, outside of any component, and import the result wherever something happens. */
export function createToasts(): ToastStackStore {
  const state = { now: NOTHING, made: 0 };
  const listeners = new Set<() => void>();
  const set = (list: Entry[], news?: Entry) => {
    const said = news ? [news.title, news.count > 1 ? `${news.count} times` : "", news.description].filter(Boolean).join(". ") : list.length ? state.now.said : "";
    state.now = { list, said };
    listeners.forEach((listener) => listener());
  };
  const store: ToastStackStore = {
    show: (message) => {
      const tone = message.tone ?? "neutral";
      const list = state.now.list;
      const old = list.find((item) => (message.id ? item.id === message.id : tone !== "busy" && item.title === message.title && item.description === message.description && item.tone === tone));
      state.made += 1;
      const entry = { ...message, tone, id: old?.id ?? message.id ?? `message-${state.made}`, count: old && !message.id ? old.count + 1 : 1, round: state.made };
      set([entry, ...list.filter((item) => item !== old)], entry);
      return entry.id;
    },
    update: (id, change) => {
      const old = state.now.list.find((item) => item.id === id);
      if (!old) return;
      state.made += 1;
      const entry = { ...old, ...change, round: state.made };
      /* A running task that only counts on is not read out every time. */
      const quiet = old.tone === "busy" && entry.tone === "busy";
      set(state.now.list.map((item) => (item === old ? entry : item)), quiet ? undefined : entry);
    },
    dismiss: (id) => set(id === undefined ? [] : state.now.list.filter((item) => item.id !== id)),
    run: (task, words) => {
      const id = store.show({ title: words.busy, tone: "busy" });
      const finish = (tone: ToastStackTone, answer: string | Omit<ToastStackMessage, "id">) => {
        const change = { tone, ...(typeof answer === "string" ? { title: answer } : answer) };
        /* Closed in the meantime: the result is still worth a message. */
        if (state.now.list.some((item) => item.id === id)) store.update(id, change);
        else store.show(change);
      };
      task.then(
        (value) => finish("success", typeof words.done === "string" ? words.done : words.done(value)),
        (error: unknown) => finish("danger", typeof words.failed === "string" ? words.failed : words.failed(error)),
      );
      return task;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read: () => state.now,
  };
  return store;
}

/** The shared store. Import it and call toasts.show() from anywhere. */
export const toasts = createToasts();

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

interface CardProps {
  entry: Entry;
  index: number;
  open: boolean;
  /** Somebody reads, or looks at another tab, so the time waits. */
  held: boolean;
  /** Down for a pile at the top, up for one at the bottom. */
  way: 1 | -1;
  y: number;
  /** The height it is cut to while something lies on it. */
  cover?: number;
  height?: number;
  time: number;
  onHeight: (id: string, height: number) => void;
  onClose: (id: string, byKey: boolean) => void;
}

function Card({ entry, index, open, held, way, y, cover, height, time, onHeight, onClose }: CardProps) {
  const reduced = useReducedMotion();
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const left = React.useRef({ round: entry.round, time });
  const [thrown, setThrown] = React.useState(0);
  const { id, tone, round, count, action } = entry;
  const covered = index > 0 && !open;
  const depth = Math.min(index, 2);
  const Icon = ICONS[tone];

  const timeUp = React.useEffectEvent(() => onClose(id, false));
  React.useEffect(() => {
    if (left.current.round !== round) left.current = { round, time };
    if (index > 0 || held || !Number.isFinite(time)) return;
    const began = performance.now();
    const timer = setTimeout(() => timeUp(), left.current.time);
    return () => {
      clearTimeout(timer);
      left.current.time = Math.max(600, left.current.time - (performance.now() - began));
    };
  }, [index, held, round, time]);

  const measured = React.useEffectEvent((next: number) => onHeight(id, next));
  React.useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(() => measured(body.offsetHeight));
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.li
      drag="x"
      dragSnapToOrigin
      dragElastic={0.7}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) < 90 && Math.abs(info.velocity.x) < 500) return;
        setThrown(Math.sign(info.offset.x));
        onClose(id, false);
      }}
      initial={{ opacity: 0, y: way * -40, scale: 0.96 }}
      animate={{ opacity: open || index < 3 ? 1 : 0, y: way * y, scale: open ? 1 : 1 - depth * 0.05, height: covered ? (cover ?? "auto") : (height ?? "auto") }}
      exit={thrown ? { opacity: 0, x: thrown * 360, transition: { duration: 0.22 } } : { opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      transition={{ type: "spring", stiffness: 420, damping: 36, ...(reduced ? { height: { duration: 0 } } : {}) }}
      style={{ zIndex: 20 - index, transformOrigin: way > 0 ? "bottom" : "top" }}
      inert={covered}
      className={`absolute inset-x-0 overflow-hidden rounded-[20px] bg-[var(--raised)] shadow-[var(--shadow-overlay)] ${way > 0 ? "top-0" : "bottom-0"}`}
    >
      <div ref={bodyRef} className={`flex items-start gap-1 p-3 transition-opacity duration-200 ${covered ? "opacity-0" : ""}`}>
        <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1">
          <div className="flex min-w-0 flex-1 basis-[130px] gap-2.5 pl-1">
            <span className="mt-px size-[18px] shrink-0">
              <Icon key={tone} aria-hidden="true" className={`size-[18px] motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:scale-50 motion-safe:starting:opacity-0 ${INKS[tone]}`} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[14px] font-medium leading-5">
                <span key={tone} className="min-w-0 [overflow-wrap:anywhere] motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                  {entry.title}
                </span>
                {count > 1 && (
                  <span className="inline-flex shrink-0 rounded-full bg-muted px-1.5 text-[12px] leading-5 text-fg-muted motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:scale-50 motion-safe:starting:opacity-0">
                    <span aria-hidden="true">×</span>
                    <RollingText text={String(count)} />
                    <span className="sr-only"> times</span>
                  </span>
                )}
              </p>
              {entry.description && <p className="text-[13px] leading-[18px] text-fg-muted [overflow-wrap:anywhere]">{entry.description}</p>}
            </div>
          </div>
          {action && (
            <button
              type="button"
              onClick={(event) => {
                action.onClick();
                onClose(id, event.detail === 0);
              }}
              className={`ml-auto h-8 cursor-pointer rounded-full px-3 text-[13px] font-medium text-select-text transition-[background-color,scale] hover:bg-select-soft motion-safe:active:scale-[0.97] ${FOCUS}`}
            >
              {action.label}
            </button>
          )}
        </div>
        <button type="button" data-close={id} aria-label={`Close: ${entry.title}`} onClick={(event) => onClose(id, event.detail === 0)} className={`grid size-8 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-muted hover:text-fg ${FOCUS}`}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </motion.li>
  );
}

export function ToastStack({ store = toasts, place = "bottom-right", limit = 4, duration = 6000, hotkey = "F8", contained = false, label = "Messages", className = "" }: ToastStackProps) {
  const { list, said } = React.useSyncExternalStore(store.subscribe, store.read, () => NOTHING);
  const [heights, setHeights] = React.useState<Record<string, number>>({});
  const [holds, setHolds] = React.useState({ pointer: false, focus: false, touch: false, away: false });
  const rootRef = React.useRef<HTMLElement>(null);
  const cameFrom = React.useRef<HTMLElement>(null);
  const hold = (change: Partial<typeof holds>) => setHolds((now) => ({ ...now, ...change }));

  const [edge, side] = place.split("-") as ["top" | "bottom", keyof typeof PLACES];
  const way = edge === "top" ? 1 : -1;
  const open = holds.pointer || holds.focus || holds.touch;
  const shown = list.slice(0, Math.max(1, limit));
  const waiting = list.length - shown.length;
  const tail = open && list.length > 1;
  /* Where each one lies once the pile is fanned out. */
  const starts = shown.reduce((all, entry) => [...all, all[all.length - 1] + (heights[entry.id] ?? 56) + GAP], [0]);
  const front = shown.length ? (heights[shown[0].id] ?? 56) : 0;
  const reach = open ? starts[starts.length - 1] - GAP : front + Math.min(2, shown.length - 1) * PEEK;

  React.useEffect(() => {
    const look = () => setHolds((now) => ({ ...now, away: document.hidden }));
    const jump = (event: KeyboardEvent) => {
      if (event.key !== hotkey) return;
      const first = rootRef.current?.querySelector<HTMLElement>("[data-close]");
      if (!first) return;
      event.preventDefault();
      first.focus();
    };
    /* A finger has no "away", so a touch outside closes the fan. */
    const outside = (event: PointerEvent) => !rootRef.current?.contains(event.target as Node) && setHolds((now) => (now.touch ? { ...now, touch: false } : now));
    document.addEventListener("visibilitychange", look);
    window.addEventListener("keydown", jump);
    window.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("keydown", jump);
      window.removeEventListener("pointerdown", outside, true);
    };
  }, [hotkey]);

  const back = () => {
    if (cameFrom.current?.isConnected) cameFrom.current.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  };
  const close = (id: string, byKey: boolean) => {
    const at = list.findIndex((entry) => entry.id === id);
    const near = shown[at + 1] ?? shown[at - 1];
    if (rootRef.current?.contains(document.activeElement)) {
      if (byKey && near) rootRef.current.querySelector<HTMLElement>(`[data-close="${CSS.escape(near.id)}"]`)?.focus();
      else back();
    }
    if (list.length < 2) setHolds((now) => ({ ...now, pointer: false, focus: false, touch: false }));
    store.dismiss(id);
  };

  return (
    <MotionConfig reducedMotion="user">
      <p role="status" className="sr-only">
        {said}
      </p>
      <section
        ref={rootRef}
        aria-label={`${label} (${hotkey})`}
        aria-hidden={!list.length}
        onPointerEnter={(event) => event.pointerType === "mouse" && hold({ pointer: true })}
        onPointerLeave={(event) => event.pointerType === "mouse" && hold({ pointer: false })}
        onPointerUp={(event) => event.pointerType !== "mouse" && hold({ touch: true })}
        onFocus={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) cameFrom.current = event.relatedTarget as HTMLElement | null;
          hold({ focus: true });
        }}
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && hold({ focus: false })}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          hold({ touch: false });
          back();
        }}
        style={{ height: reach }}
        className={`z-50 w-[min(360px,calc(100%-32px))] text-left text-fg ${contained ? "absolute" : "fixed"} ${edge === "top" ? "top-4" : "bottom-4"} ${PLACES[side]} ${list.length ? "" : "pointer-events-none"} ${className}`}
      >
        <ol>
          <AnimatePresence>
            {shown.map((entry, index) => (
              <Card
                key={entry.id}
                entry={entry}
                index={index}
                open={open}
                held={open || holds.away}
                way={way}
                y={open ? starts[index] : Math.min(index, 2) * PEEK}
                cover={front}
                height={heights[entry.id]}
                time={entry.duration ?? (entry.tone === "busy" || entry.tone === "danger" ? Infinity : duration)}
                onHeight={(id, height) => setHeights((now) => (now[id] === height ? now : { ...now, [id]: height }))}
                onClose={close}
              />
            ))}
          </AnimatePresence>
        </ol>
        {tail && (
          /* Lets presses through to the page, apart from the button, which reaches over the gap to the pile. */
          <div className={`pointer-events-none absolute inset-x-0 flex h-8 items-center justify-between gap-2 pl-4 text-[12px] text-fg-muted motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0 ${edge === "top" ? "top-full mt-2" : "bottom-full mb-2"}`}>
            <span>{waiting > 0 && `${waiting} more waiting`}</span>
            <button
              type="button"
              onClick={() => {
                back();
                hold({ pointer: false, focus: false, touch: false });
                store.dismiss();
              }}
              className={`pointer-events-auto relative h-8 cursor-pointer rounded-full bg-[var(--raised)] px-3 font-medium text-fg shadow-[var(--shadow-btn-secondary)] transition-[scale] before:absolute before:inset-x-0 before:h-2 ${edge === "top" ? "before:bottom-full" : "before:top-full"} motion-safe:active:scale-[0.97] ${FOCUS}`}
            >
              Clear all
            </button>
          </div>
        )}
      </section>
    </MotionConfig>
  );
}

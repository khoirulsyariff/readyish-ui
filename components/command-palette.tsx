"use client";

import * as React from "react";
import { ChevronRight, CornerDownLeft, LoaderCircle, Search } from "lucide-react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";

export interface CommandPaletteItem {
  /** A unique name for this action. */
  id: string;
  /** What it does, as a short order. */
  label: string;
  /** The heading it stands under. */
  group?: string;
  /** A few more words, such as where something is. */
  detail?: string;
  /** A small picture in front. */
  icon?: React.ReactNode;
  /** Other words people may type for it. */
  keywords?: string[];
  /** Keys that do the same elsewhere, such as "mod+d". */
  shortcut?: string;
  /** What to ask next, in the same field. Needs choices. */
  question?: string;
  /** The answers to choose from. They may ask further questions. */
  choices?: CommandPaletteItem[];
}

export interface CommandPaletteProps {
  /** The actions, in the order they are shown. */
  commands: CommandPaletteItem[];
  /** Does what was chosen. Gets the choice and the actions that led to it. While a promise runs the row waits, and an error is shown there. */
  onRun: (item: CommandPaletteItem, path: CommandPaletteItem[]) => void | Promise<unknown>;
  /** The ids of actions used lately, the latest first. */
  defaultRecent?: string[];
  /** Called with the new list after an action was used. */
  onRecentChange?: (ids: string[]) => void;
  /** The text on the button that opens it. */
  label?: string;
  /** The hint in the empty field. */
  placeholder?: string;
  /** The keys that open it from anywhere on the page. An empty text turns them off. */
  hotkey?: string;
  /** Whether it is open, when you control it. */
  open?: boolean;
  /** Whether it is open at the start. */
  defaultOpen?: boolean;
  /** Called when it opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** A box to stay in instead of the window. Pass null until the box is there. */
  container?: HTMLElement | null;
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

const noSubscribe = () => () => {};
/** Apple keyboards have their own signs. The server cannot know, so the first picture is the same everywhere. */
const useApple = () => React.useSyncExternalStore(noSubscribe, () => /mac|iphone|ipad/i.test(navigator.platform), () => false);
const APPLE: Record<string, string> = { mod: "⌘", ctrl: "⌃", alt: "⌥", shift: "⇧", enter: "↵", backspace: "⌫" };
const OTHER: Record<string, string> = { mod: "Ctrl", ctrl: "Ctrl", alt: "Alt", shift: "Shift", enter: "Enter", backspace: "Backspace" };
/** "mod+d" becomes ⌘D or Ctrl D. */
const keysOf = (keys: string, apple: boolean) => keys.split("+").map((key) => (apple ? APPLE : OTHER)[key] ?? (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1)));

const LAYER =
  "group/layer inset-0 m-0 hidden size-full max-h-none max-w-none overflow-hidden border-0 bg-[var(--scrim)] p-0 text-left text-fg opacity-0 outline-none transition-[opacity,display,overlay] duration-300 transition-discrete open:opacity-100 starting:open:opacity-0";

/** While a window is open the page behind it stands still, and does not jump when its scrollbar goes. */
const STILL = "html:has(dialog[data-layer]:modal){overflow:hidden}html:has(dialog[data-layer=bar]:modal){scrollbar-gutter:stable}";

/** Opens a dialog over the window, or inside a box. Everything behind it rests, and the focus comes back afterwards. */
function useLayer(open: boolean, onClose: () => void, box?: HTMLElement | null) {
  const layerRef = React.useRef<HTMLDialogElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const fromRef = React.useRef<Element | null>(null);
  const downRef = React.useRef(false);

  React.useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!open || !layer || box === null) return;
    const active = document.activeElement;
    const called = active !== document.body;
    if (called && !layer.contains(active)) fromRef.current = active;
    const trigger = triggerRef.current;
    const behind = box ? [...box.children].filter((each) => each !== layer && !each.hasAttribute("inert")) : [];
    if (box) {
      layer.setAttribute("open", "");
    } else {
      layer.dataset.layer = window.innerWidth > document.documentElement.clientWidth ? "bar" : "";
      layer.showModal();
    }
    behind.forEach((each) => each.setAttribute("inert", ""));
    /* A box that is open from the start leaves the focus of the page alone. */
    const first = [...layer.querySelectorAll<HTMLElement>("[data-first]")].find((each) => each.closest("dialog") === layer);
    if (!box || called) (first ?? layer).focus({ preventScroll: true });
    return () => {
      const inside = layer.contains(document.activeElement);
      layer.close();
      behind.forEach((each) => each.removeAttribute("inert"));
      const back = fromRef.current?.isConnected ? fromRef.current : trigger;
      if (inside && back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [open, box]);

  const layerProps = {
    tabIndex: -1,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    },
    /* The back gesture of a phone. */
    onCancel: (event: React.SyntheticEvent) => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      onClose();
    },
    /* Only a press that starts and ends outside closes it, not the end of a text selection. */
    onPointerDown: (event: React.PointerEvent) => {
      downRef.current = event.target === event.currentTarget;
    },
    onClick: (event: React.MouseEvent) => {
      if (downRef.current && event.target === event.currentTarget) onClose();
      downRef.current = false;
    },
  };
  return { layerRef, triggerRef, layerProps };
}

/** Counts how often it was opened, so that every time starts fresh. */
function useSession(open: boolean) {
  const [last, setLast] = React.useState({ open, count: 0 });
  if (last.open !== open) setLast({ open, count: last.count + (open ? 1 : 0) });
  return last.count;
}

/** Follows the height of its content, so a panel grows and shrinks instead of jumping. */
function Fit({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const innerRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const inner = innerRef.current;
    const outer = inner?.parentElement;
    if (!inner || !outer) return;
    const observer = new ResizeObserver(() => {
      outer.style.height = `${inner.offsetHeight}px`;
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return (
    <div className={`overflow-hidden motion-safe:transition-[height] motion-safe:duration-300 ${EASE} ${className}`}>
      <div ref={innerRef}>{children}</div>
    </div>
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

interface Found {
  score: number;
  marks: number[];
}

/** Finds the letters of a word in a text, in order. In longer words one letter may be wrong. */
function find(word: string, text: string): Found | null {
  const low = text.toLowerCase();
  const seen = new Map<string, Found | null>();
  const better = (a: Found | null, b: Found | null, plus: number): Found | null => (b && (!a || b.score + plus > a.score) ? { score: b.score + plus, marks: b.marks } : a);
  const go = (at: number, from: number, near: boolean, slips: number): Found | null => {
    if (at === word.length) return { score: 0, marks: [] };
    const key = `${at} ${from} ${near} ${slips}`;
    const known = seen.get(key);
    if (known !== undefined) return known;
    let best = from < low.length ? go(at, from + 1, false, slips) : null;
    if (from < low.length && low[from] === word[at]) {
      const rest = go(at + 1, from + 1, true, slips);
      const first = from === 0 || /[\s(-]/.test(low[from - 1]);
      if (rest) best = better(best, { score: rest.score, marks: [from, ...rest.marks] }, near || first ? 3 : 1);
    }
    if (slips) best = better(best, go(at + 1, from, near, slips - 1), -3);
    seen.set(key, best);
    return best;
  };
  const best = go(0, 0, false, word.length > 3 ? 1 : 0);
  return best && best.score / word.length > 1.7 ? best : null;
}

/** Every typed word must be somewhere: in the name, or in the other words for it. */
function rank(item: CommandPaletteItem, words: string[]) {
  const hits = words.map((word) => {
    const own = find(word, item.label);
    if (own) return { ...own, also: "" };
    const other = (item.keywords ?? NONE).map((also) => ({ also, hit: find(word, also) })).filter((entry) => entry.hit).sort((a, b) => b.hit!.score - a.hit!.score)[0];
    return other ? { score: other.hit!.score - 1, marks: [], also: other.also } : null;
  });
  if (hits.some((hit) => !hit)) return null;
  return { item, score: hits.reduce((sum, hit) => sum + hit!.score, 0), marks: new Set(hits.flatMap((hit) => hit!.marks)), also: hits.find((hit) => hit!.also)?.also ?? "" };
}

type Row = NonNullable<ReturnType<typeof rank>>;
const plain = (item: CommandPaletteItem): Row => ({ item, score: 0, marks: new Set(), also: "" });

function Marked({ text, marks }: { text: string; marks: Set<number> }) {
  return [...text].map((letter, index) =>
    marks.has(index) ? (
      <mark key={index} className="bg-transparent font-semibold text-select-text">
        {letter}
      </mark>
    ) : (
      letter
    ),
  );
}

function Palette({ commands, recent, placeholder, onRun, onUsed, onDone }: { commands: CommandPaletteItem[]; recent: string[]; placeholder: string; onRun: CommandPaletteProps["onRun"]; onUsed: (id: string) => void; onDone: () => void }) {
  const [query, setQuery] = React.useState("");
  const [path, setPath] = React.useState<CommandPaletteItem[]>([]);
  const [at, setAt] = React.useState<string | null>(null);
  const [run, setRun] = React.useState<{ id: string; state: "busy" | "done" | "failed"; note: string } | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const apple = useApple();
  const still = useReducedMotion();
  const baseId = React.useId();
  React.useEffect(() => () => clearTimeout(timer.current), []);

  const parent = path.at(-1);
  const items = parent ? (parent.choices ?? []) : commands;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lately = parent ? [] : recent.flatMap((id) => items.find((item) => item.id === id) ?? []);
  const others = items.filter((item) => !lately.includes(item));
  const groups = [...new Set(others.map((item) => item.group ?? ""))];
  const sections: { title: string; rows: Row[] }[] = words.length
    ? [{ title: "", rows: items.flatMap((item) => rank(item, words) ?? []).sort((a, b) => b.score - a.score || Number(lately.includes(b.item)) - Number(lately.includes(a.item))) }]
    : [{ title: "Used lately", rows: lately.map(plain) }, ...groups.map((title) => ({ title, rows: others.filter((item) => (item.group ?? "") === title).map(plain) }))].filter((section) => section.rows.length);
  const rows = sections.flatMap((section) => section.rows);
  const active = rows.find((row) => row.item.id === at)?.item ?? rows[0]?.item;
  const busy = run?.state === "busy" || run?.state === "done";

  const idOf = (item: CommandPaletteItem) => `${baseId}-${path.length}-${item.id}`;
  const goTo = (item?: CommandPaletteItem) => {
    if (!item) return;
    setAt(item.id);
    const list = listRef.current;
    const row = document.getElementById(idOf(item));
    if (!list || !row) return;
    const box = list.getBoundingClientRect();
    const place = row.getBoundingClientRect();
    /* The first row also brings its heading back. */
    if (place.top < box.top + 32) list.scrollTop -= box.top + 32 - place.top;
    else if (place.bottom > box.bottom - 8) list.scrollTop += place.bottom - box.bottom + 8;
  };
  const turn = (next: CommandPaletteItem[], stay: string | null = null) => {
    setPath(next);
    setQuery("");
    setAt(stay);
    setRun(null);
    listRef.current?.scrollTo(0, 0);
  };
  const choose = async (item?: CommandPaletteItem) => {
    if (!item || busy) return;
    if (item.choices) return turn([...path, item]);
    setAt(item.id);
    try {
      const work = onRun(item, path);
      if (work) {
        setRun({ id: item.id, state: "busy", note: `${item.label}: working on it` });
        await work;
        setRun({ id: item.id, state: "done", note: `${item.label}: done` });
        timer.current = setTimeout(onDone, 700);
      }
      onUsed((path[0] ?? item).id);
      if (!work) onDone();
    } catch (error) {
      setRun({ id: item.id, state: "failed", note: (error instanceof Error && error.message) || "That did not work." });
    }
  };

  return (
    <MotionConfig reducedMotion="user" transition={still ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 42 }}>
      <div className="flex min-h-12 items-center gap-2 px-4">
        <Search aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
        {parent && (
          <button key={parent.id} type="button" tabIndex={-1} aria-label={`Back from ${parent.label}`} onClick={() => turn(path.slice(0, -1), parent.id)} className={`h-7 max-w-[45%] shrink-0 cursor-pointer truncate rounded-full bg-select-soft px-2.5 text-[12px] font-medium text-select-text motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:starting:translate-y-3 motion-safe:starting:opacity-0 ${EASE} ${FOCUS}`}>
            {parent.label}
          </button>
        )}
        <input
          data-first=""
          role="combobox"
          aria-expanded={rows.length > 0}
          aria-controls={`${baseId}-list`}
          aria-activedescendant={active && idOf(active)}
          aria-autocomplete="list"
          aria-label={parent?.question ?? placeholder}
          placeholder={parent?.question ?? placeholder}
          autoComplete="off"
          spellCheck={false}
          value={query}
          readOnly={busy}
          onChange={(event) => {
            setQuery(event.target.value);
            setAt(null);
            setRun(null);
            listRef.current?.scrollTo(0, 0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            const index = rows.findIndex((row) => row.item === active);
            if (event.key === "ArrowDown") goTo(rows[(index + 1) % rows.length]?.item);
            else if (event.key === "ArrowUp") goTo(rows[(index - 1 + rows.length) % rows.length]?.item);
            else if (event.key === "Enter") choose(active);
            else if (event.key === "Backspace" && !query && parent && !busy) turn(path.slice(0, -1), parent.id);
            else return;
            event.preventDefault();
          }}
          className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-subtle"
        />
      </div>
      <Fit>
        <motion.div ref={listRef} layoutScroll className="relative max-h-[min(300px,48dvh)] overflow-y-auto overscroll-contain px-2 pb-2">
          <div role="listbox" id={`${baseId}-list`} aria-label={parent?.label ?? "Actions"} key={path.length} className={`motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:starting:translate-x-4 motion-safe:starting:opacity-0 ${EASE}`}>
            {sections.map((section) => (
              <div key={section.title} role="group" aria-label={section.title || undefined}>
                {section.title && (
                  <p aria-hidden="true" className="px-2.5 pb-1 pt-2.5 text-[12px] leading-4 text-fg-subtle">
                    {section.title}
                  </p>
                )}
                {section.rows.map(({ item, marks, also }) => {
                  const on = item === active;
                  const state = run?.id === item.id ? run.state : undefined;
                  return (
                    <motion.div
                      key={item.id}
                      layout="position"
                      role="option"
                      id={idOf(item)}
                      aria-selected={on}
                      aria-disabled={busy || undefined}
                      onPointerMove={() => !busy && !on && setAt(item.id)}
                      /* The field keeps the focus. */
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(item)}
                      className="relative isolate flex min-h-10 cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-[13px] leading-[18px]"
                    >
                      {on && <motion.span layoutId={`${baseId}-at`} aria-hidden="true" style={{ borderRadius: 12 }} className={`absolute inset-0 -z-10 ${state === "failed" ? "bg-danger-soft" : "bg-subtle"}`} />}
                      {item.icon && (
                        <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center [&_svg]:size-4 ${on ? "text-fg" : "text-fg-muted"}`}>
                          {item.icon}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <span className="mr-2">
                          <Marked text={item.label} marks={marks} />
                        </span>
                        {state === "failed" ? <span className="block text-[12px] text-danger-text">{run?.note} Press again to retry.</span> : (also || item.detail) && <span className="inline-block text-[12px] text-fg-muted">{also ? `also “${also}”` : item.detail}</span>}
                      </span>
                      {state === "busy" ? (
                        <LoaderCircle aria-hidden="true" className="size-4 shrink-0 text-fg-muted motion-safe:animate-spin" />
                      ) : state === "done" ? (
                        <DrawnCheck className="size-4 shrink-0 text-success-text" />
                      ) : item.choices ? (
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
                      ) : (
                        item.shortcut && <span className="shrink-0 text-[12px] text-fg-subtle">{keysOf(item.shortcut, apple).join(apple ? "" : " ")}</span>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            ))}
            {rows.length === 0 && <p className="px-2.5 py-6 text-center text-[13px] text-fg-muted [overflow-wrap:anywhere]">{query ? `Nothing sounds like “${query}”.` : "There is nothing to choose here."}</p>}
          </div>
        </motion.div>
      </Fit>
      <div className="flex min-h-9 items-center justify-between gap-3 border-t border-border px-4 py-2 text-[12px] leading-4 text-fg-muted">
        <p role="status" className="min-w-0 [overflow-wrap:anywhere]">
          {run ? run.note : words.length ? `${rows.length} found` : parent ? "Backspace goes back" : `${items.length} actions`}
        </p>
        {active && !busy && (
          <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
            {run?.state === "failed" ? "Try again" : active.choices ? "Next question" : "Do it"}
            <CornerDownLeft className="size-3.5" />
          </span>
        )}
      </div>
    </MotionConfig>
  );
}

export function CommandPalette({
  commands,
  onRun,
  defaultRecent = NONE,
  onRecentChange,
  label = "Find an action",
  placeholder = "What do you want to do?",
  hotkey = "mod+k",
  open,
  defaultOpen = false,
  onOpenChange,
  container,
  className = "",
}: CommandPaletteProps) {
  const [isOpen, setOpen] = useValue(open, defaultOpen, onOpenChange);
  const [recent, setRecent] = useValue<string[]>(undefined, defaultRecent, onRecentChange);
  const session = useSession(isOpen);
  const apple = useApple();
  const { layerRef, triggerRef, layerProps } = useLayer(isOpen, () => setOpen(false), container);

  const press = React.useEffectEvent((event: KeyboardEvent) => {
    const parts = hotkey.toLowerCase().split("+");
    const key = parts.pop();
    const mod = apple ? event.metaKey : event.ctrlKey;
    if (!key || event.key.toLowerCase() !== key || parts.includes("mod") !== mod || parts.includes("alt") !== event.altKey || parts.includes("shift") !== event.shiftKey) return;
    event.preventDefault();
    setOpen(!isOpen);
  });
  React.useEffect(() => {
    const listen = (event: KeyboardEvent) => press(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const layer = (
    <dialog ref={layerRef} aria-label={label} {...layerProps} className={`${LAYER} open:block ${container ? "absolute z-20 p-3" : "fixed px-3 pt-[12dvh]"}`}>
      <div className={`mx-auto w-full max-w-[520px] overflow-hidden rounded-[20px] bg-[var(--raised)] shadow-[var(--shadow-overlay)] motion-safe:scale-[0.97] motion-safe:transition-[scale] motion-safe:duration-200 motion-safe:group-open/layer:scale-100 motion-safe:starting:group-open/layer:scale-[0.97] ${EASE}`}>
        <Palette key={session} commands={commands} recent={recent} placeholder={placeholder} onRun={onRun} onUsed={(id) => setRecent([id, ...recent.filter((each) => each !== id)].slice(0, 3))} onDone={() => setOpen(false)} />
      </div>
    </dialog>
  );
  return (
    <div className={`w-full min-w-0 text-left text-fg ${className}`}>
      <style href="arc-layer" precedence="default">{STILL}</style>
      <button ref={triggerRef} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={`flex h-10 w-full cursor-pointer items-center gap-2.5 rounded-full bg-subtle px-4 text-[13px] text-fg-muted transition-colors hover:bg-muted ${FOCUS}`}>
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        {hotkey && <span className="shrink-0 text-[12px] text-fg-subtle">{keysOf(hotkey, apple).join(apple ? "" : " ")}</span>}
      </button>
      {container ? createPortal(layer, container) : layer}
    </div>
  );
}

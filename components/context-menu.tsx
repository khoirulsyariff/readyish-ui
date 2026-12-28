"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { flushSync } from "react-dom";

export interface ContextMenuItem {
  /** A unique name for this item. */
  id: string;
  /** What it does, in a few words. */
  label: string;
  /** A small picture in front. */
  icon?: React.ReactNode;
  /** Keys that do the same while the focus is in the area, such as "mod+d". */
  shortcut?: string;
  /** Makes it a switch with a check. The menu stays open when it is pressed. */
  checked?: boolean;
  /** Why it cannot be used now. Shown when someone gets to it. */
  disabled?: string;
  /** Marks an action that takes something away. */
  danger?: boolean;
  /** A menu that opens beside it. */
  items?: ContextMenuEntry[];
}

/** An item, or a line between two groups of items. */
export type ContextMenuEntry = ContextMenuItem | "line";

export interface ContextMenuProps {
  /** The area that has its own menu. Elements in it with a data-context attribute are told apart. */
  children: React.ReactNode;
  /** The menu, or a function that makes it for the data-context value that was pressed. */
  items: ContextMenuEntry[] | ((target?: string) => ContextMenuEntry[]);
  /** Called with the chosen item and the data-context value it was chosen for. */
  onSelect: (item: ContextMenuItem, target?: string) => void;
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** The name of the menu for screen readers. */
  label?: string;
  /** Extra classes for the area. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";

const noSubscribe = () => () => {};
/** Apple keyboards have their own signs. The server cannot know, so the first picture is the same everywhere. */
const useApple = () => React.useSyncExternalStore(noSubscribe, () => /mac|iphone|ipad/i.test(navigator.platform), () => false);
const APPLE: Record<string, string> = { mod: "⌘", ctrl: "⌃", alt: "⌥", shift: "⇧", enter: "↵", backspace: "⌫" };
const OTHER: Record<string, string> = { mod: "Ctrl", ctrl: "Ctrl", alt: "Alt", shift: "Shift", enter: "Enter", backspace: "Backspace" };
/** "mod+d" becomes ⌘D or Ctrl D. */
const keysOf = (keys: string, apple: boolean) => keys.split("+").map((key) => (apple ? APPLE : OTHER)[key] ?? (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1)));

type Point = [number, number];
/** Whether a point lies in a triangle. */
const within = (p: Point, a: Point, b: Point, c: Point) => {
  const side = (u: Point, v: Point) => (p[0] - v[0]) * (u[1] - v[1]) - (u[0] - v[0]) * (p[1] - v[1]);
  const signs = [side(a, b), side(b, c), side(c, a)];
  return signs.every((sign) => sign >= 0) || signs.every((sign) => sign <= 0);
};
const isItem = (entry: ContextMenuEntry): entry is ContextMenuItem => entry !== "line";
const flat = (entries: ContextMenuEntry[]): ContextMenuItem[] => entries.filter(isItem).flatMap((item) => [item, ...flat(item.items ?? [])]);

interface LevelProps {
  entries: ContextMenuEntry[];
  /** The pointer, or the item it opens beside. */
  from: Point | HTMLElement;
  /** Opened by the keyboard, so its first item gets the focus. */
  keys: boolean;
  label: string;
  onChoose: (item: ContextMenuItem) => void;
  /** Goes back to the menu before. The first one closes. */
  onBack: () => void;
}

function Level({ entries, from, keys, label, onChoose, onBack }: LevelProps) {
  const [at, setAt] = React.useState<string | null>(null);
  const [sub, setSub] = React.useState<{ id: string; keys: boolean; from: HTMLElement } | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);
  const lastRef = React.useRef<Point>([0, 0]);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const typed = React.useRef({ text: "", time: 0 });
  const apple = useApple();
  const still = useReducedMotion();
  const baseId = React.useId();
  const items = entries.filter(isItem);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  React.useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    if (!panel.matches(":popover-open")) panel.showPopover();
    const room = { width: document.documentElement.clientWidth, height: window.innerHeight };
    const size = { width: panel.offsetWidth, height: panel.offsetHeight };
    const clamp = (value: number, most: number) => Math.max(8, Math.min(value, most - 8));
    const spot = from instanceof HTMLElement ? from.getBoundingClientRect() : null;
    const [x, y] = from instanceof HTMLElement ? [0, 0] : from;
    const right = spot ? spot.right - 2 : x;
    const left = (spot ? spot.left + 2 : x) - size.width;
    const fits = right + size.width <= room.width - 8;
    /* Beside the item, or under it when neither side has room. */
    const beside = fits || left >= 8;
    const across = beside ? (fits ? right : left) : (spot ? spot.left + 14 : x - size.width);
    const up = !spot && y + size.height > room.height - 8 && y - size.height >= 8;
    const down = spot ? (beside ? spot.top - 6 : spot.bottom) : up ? y - size.height : y;
    panel.style.left = `${clamp(across, room.width - size.width)}px`;
    panel.style.top = `${clamp(down, room.height - Math.min(size.height, room.height - 16))}px`;
    panel.style.transformOrigin = `${fits ? "left" : "right"} ${up ? "bottom" : "top"}`;
    const first = panel.querySelector<HTMLElement>("[data-item]");
    if (keys) first?.focus({ preventScroll: true });
    else if (!spot) panel.focus({ preventScroll: true });
  }, [from, keys]);

  const own = () => [...(ref.current?.querySelectorAll<HTMLElement>("[data-item]") ?? [])].filter((each) => each.closest("[role=menu]") === ref.current);
  const openSub = (item: ContextMenuItem, byKeys: boolean) => {
    const host = own().find((each) => each.dataset.item === item.id);
    if (item.items && !item.disabled && host) setSub({ id: item.id, keys: byKeys, from: host });
  };
  const reach = (item: ContextMenuItem, host: HTMLElement) => {
    clearTimeout(timer.current);
    host.focus({ preventScroll: true });
    if (sub?.id === item.id) return;
    setSub(null);
    if (item.items) timer.current = setTimeout(() => openSub(item, false), 110);
  };
  const choose = (item: ContextMenuItem, byKeys: boolean) => {
    if (item.disabled) return;
    if (item.items) return openSub(item, byKeys);
    onChoose(item);
  };
  /** Whether the pointer is on its way to the open menu beside. Then the items it crosses do not matter. */
  const heading = (now: Point) => {
    const next = sub && ref.current?.querySelector("[role=menu]")?.getBoundingClientRect();
    const last = lastRef.current;
    if (!next) return false;
    const toRight = next.left > last[0];
    const edge = toRight ? next.left : next.right;
    return now[0] !== last[0] && within(now, [last[0] + (toRight ? -4 : 4), last[1]], [edge, next.top - 8], [edge, next.bottom + 8]);
  };

  return (
    <div
      ref={ref}
      popover="manual"
      role="menu"
      aria-label={label}
      tabIndex={-1}
      onPointerMove={(event) => {
        event.stopPropagation();
        if (event.pointerType === "touch") return;
        const now: Point = [event.clientX, event.clientY];
        const host = (event.target as Element).closest<HTMLElement>("[data-item]");
        const item = items.find((each) => each.id === host?.dataset.item);
        const onWay = heading(now);
        if (Math.hypot(now[0] - lastRef.current[0], now[1] - lastRef.current[1]) > 2) lastRef.current = now;
        if (!item || !host || item.id === sub?.id) return clearTimeout(timer.current);
        if (onWay) {
          clearTimeout(timer.current);
          timer.current = setTimeout(() => host.matches(":hover") && reach(item, host), 280);
        } else if (item.id !== at || document.activeElement !== host) reach(item, host);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        const all = own();
        const here = all.findIndex((each) => each === document.activeElement);
        const item = items[here];
        const step = { ArrowDown: here + 1, ArrowUp: here < 0 ? -1 : here - 1, Home: 0, End: all.length - 1 }[event.key];
        if (step !== undefined) {
          setSub(null);
          all.at(step % all.length)?.focus();
        } else if (event.key === "Enter" || event.key === " ") {
          if (item) choose(item, true);
        } else if (event.key === "ArrowRight") {
          if (item?.items) openSub(item, true);
        } else if (event.key === "Escape" || event.key === "Tab" || (event.key === "ArrowLeft" && from instanceof HTMLElement)) onBack();
        else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
          /* Letters typed quickly belong together. */
          const letter = event.key.toLowerCase();
          const find = (text: string) => [...items.slice(here + (text.length > 1 ? 0 : 1)), ...items].find((each) => each.label.toLowerCase().startsWith(text));
          const word = (event.timeStamp - typed.current.time < 600 ? typed.current.text : "") + letter;
          /* The same letter again goes on to the next item that starts with it. */
          const text = find(word) ? word : letter;
          typed.current = { text, time: event.timeStamp };
          const hit = find(text);
          all.find((each) => each.dataset.item === hit?.id)?.focus();
        } else return;
        event.preventDefault();
      }}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-16px)] min-w-[200px] max-w-[min(280px,calc(100vw-16px))] overflow-y-auto overscroll-contain rounded-[16px] border-0 p-1.5 text-left text-[13px] leading-[18px] text-fg shadow-[var(--shadow-overlay)] outline-none [background:linear-gradient(var(--raised),var(--raised))_var(--bg)] motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-[0.96] motion-safe:starting:opacity-0"
    >
      {items.length === 0 && <p className="px-2.5 py-1.5 text-fg-muted">Nothing to do here</p>}
      {entries.map((entry, index) => {
        if (entry === "line") return <hr key={`line-${index}`} className="mx-2.5 my-1.5 border-border" />;
        const on = at === entry.id;
        const open = sub?.id === entry.id;
        return (
          <React.Fragment key={entry.id}>
            <div
              role={entry.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={entry.checked}
              aria-disabled={entry.disabled ? true : undefined}
              aria-haspopup={entry.items ? "menu" : undefined}
              aria-expanded={entry.items ? open : undefined}
              data-item={entry.id}
              tabIndex={-1}
              onFocus={() => setAt(entry.id)}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                choose(entry, false);
              }}
              className={`relative isolate flex min-h-9 cursor-default select-none items-start gap-2.5 px-2.5 py-[9px] outline-none ${entry.danger && !entry.disabled ? "text-danger-text" : ""}`}
            >
              {on && <motion.span layoutId={`${baseId}-at`} aria-hidden="true" transition={still ? { duration: 0 } : { type: "spring", stiffness: 700, damping: 48 }} style={{ borderRadius: 10 }} className={`absolute inset-0 -z-10 ${entry.danger && !entry.disabled ? "bg-danger-soft" : "bg-subtle"}`} />}
              {(entry.icon || entry.checked !== undefined) && (
                <span aria-hidden="true" className={`grid h-[18px] w-4 shrink-0 place-items-center [&_svg]:size-4 ${entry.disabled ? "opacity-45" : ""}`}>
                  {entry.checked === undefined ? (
                    entry.icon
                  ) : (
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3.5 8.6 6.7 11.6 12.5 4.9" pathLength={1} strokeDasharray={1} strokeDashoffset={entry.checked ? 0 : 1} className={`motion-safe:transition-[stroke-dashoffset] motion-safe:duration-300 ${entry.checked ? "" : "opacity-0"}`} />
                    </svg>
                  )}
                </span>
              )}
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className={entry.disabled ? "text-fg-subtle" : ""}>{entry.label}</span>
                {entry.disabled && (
                  <span className={`grid text-[12px] leading-4 text-fg-muted motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 ${on ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"}`}>
                    <span className="min-h-0 overflow-hidden">{entry.disabled}</span>
                  </span>
                )}
              </span>
              {entry.items ? <ChevronRight aria-hidden="true" className="mt-px size-4 shrink-0 text-fg-subtle" /> : entry.shortcut && <span className="shrink-0 pl-3 text-[12px] text-fg-subtle">{keysOf(entry.shortcut, apple).join(apple ? "" : " ")}</span>}
            </div>
            {open && sub && entry.items && (
              <Level
                entries={entry.items}
                from={sub.from}
                keys={sub.keys}
                label={entry.label}
                onChoose={onChoose}
                onBack={() => {
                  sub.from.focus({ preventScroll: true });
                  setSub(null);
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function ContextMenu({ children, items, onSelect, onOpenChange, label = "Actions", className = "" }: ContextMenuProps) {
  const [open, setOpen] = React.useState<{ from: Point; target?: string; keys: boolean; count: number } | null>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const hostRef = React.useRef<HTMLElement | null>(null);
  const backRef = React.useRef<Element | null>(null);
  const pressRef = React.useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const spentRef = React.useRef(false);
  const apple = useApple();
  const hintId = React.useId();
  const entriesFor = (target?: string) => (typeof items === "function" ? items(target) : items);
  const hostOf = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>("[data-context]") : null);

  const show = (from: Point, node: EventTarget | null, keys: boolean) => {
    hostRef.current?.removeAttribute("data-context-open");
    hostRef.current = hostOf(node);
    hostRef.current?.setAttribute("data-context-open", "");
    if (!open) {
      backRef.current = document.activeElement;
      onOpenChange?.(true);
    }
    setOpen({ from, target: hostRef.current?.dataset.context, keys, count: (open?.count ?? 0) + 1 });
  };
  const close = React.useCallback(
    (focus: boolean) => {
      hostRef.current?.removeAttribute("data-context-open");
      flushSync(() => setOpen(null));
      const back = backRef.current;
      if (focus && back instanceof HTMLElement) (back === document.body ? rootRef.current : back)?.focus({ preventScroll: true });
      onOpenChange?.(false);
    },
    [onOpenChange],
  );
  const stopPress = () => {
    if (pressRef.current) clearTimeout(pressRef.current.timer);
    pressRef.current = null;
  };
  const select = (item: ContextMenuItem) => {
    if (item.checked === undefined) close(true);
    onSelect(item, open?.target);
  };

  const isOpen = open !== null;
  const leave = React.useEffectEvent((focus: boolean) => close(focus));
  React.useEffect(() => {
    if (!isOpen) return;
    const inside = (event: Event) => event.target instanceof Element && !!event.target.closest("[role=menu]") && !!rootRef.current?.contains(event.target);
    const press = (event: Event) => !inside(event) && leave(false);
    const scroll = (event: Event) => !inside(event) && leave(true);
    const blur = () => leave(true);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", blur);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", blur);
      window.removeEventListener("blur", blur);
    };
  }, [isOpen]);
  React.useEffect(
    () => () => {
      stopPress();
      hostRef.current?.removeAttribute("data-context-open");
    },
    [],
  );

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      aria-describedby={hintId}
      tabIndex={0}
      onContextMenu={(event) => {
        event.preventDefault();
        /* A long press has opened it already on some phones, and the keyboard on some computers. */
        if (open && event.button !== 2) return;
        if ((event.target as Element).closest("[role=menu]")) return;
        stopPress();
        spentRef.current = event.button !== 2;
        show([event.clientX, event.clientY], event.target, false);
      }}
      onPointerDown={(event) => {
        spentRef.current = false;
        if (event.pointerType === "mouse" || (event.target as Element).closest("[role=menu]")) return;
        const { clientX: x, clientY: y, target } = event;
        stopPress();
        pressRef.current = {
          x,
          y,
          timer: setTimeout(() => {
            spentRef.current = true;
            navigator.vibrate?.(8);
            show([x, y], target, false);
          }, 450),
        };
      }}
      onPointerMove={(event) => pressRef.current && Math.hypot(event.clientX - pressRef.current.x, event.clientY - pressRef.current.y) > 8 && stopPress()}
      onPointerUp={stopPress}
      onPointerCancel={stopPress}
      /* Letting go after a long press is not a press on what lies under it. */
      onClickCapture={(event) => {
        if (spentRef.current) {
          event.preventDefault();
          event.stopPropagation();
        }
        spentRef.current = false;
      }}
      onKeyDown={(event) => {
        if (open) return;
        const node = event.target as HTMLElement;
        if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
          event.preventDefault();
          const box = (hostOf(node) ?? node).getBoundingClientRect();
          return show([box.left + 16, box.top + Math.min(box.height, 40)], node, true);
        }
        const wanted = (keys: string) => {
          const parts = keys.toLowerCase().split("+");
          const mod = apple ? event.metaKey : event.ctrlKey;
          return event.key.toLowerCase() === parts.at(-1) && parts.includes("mod") === mod && parts.includes("shift") === event.shiftKey && parts.includes("alt") === event.altKey;
        };
        const target = hostOf(node)?.dataset.context;
        const item = flat(entriesFor(target)).find((each) => each.shortcut && !each.disabled && wanted(each.shortcut));
        if (!item || (node.matches("input,textarea,[contenteditable]") && !item.shortcut?.includes("mod"))) return;
        event.preventDefault();
        onSelect(item, target);
      }}
      className={`min-w-0 text-left text-fg [-webkit-touch-callout:none] pointer-coarse:select-none ${FOCUS} ${className}`}
    >
      {children}
      <span id={hintId} className="sr-only">
        Press Shift and F10 for actions
      </span>
      {open && <Level key={open.count} entries={entriesFor(open.target)} from={open.from} keys={open.keys} label={label} onChoose={select} onBack={() => close(true)} />}
    </div>
  );
}

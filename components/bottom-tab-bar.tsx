"use client";

import * as React from "react";
import { ArrowUp } from "lucide-react";
import { useReducedMotion } from "motion/react";

export interface BottomTabBarItem {
  /** A unique name for this tab. */
  id: string;
  /** One short word below the icon. */
  label: string;
  /** An icon. */
  icon: React.ReactNode;
  /** Where it leads. Without it, the tab is a button. */
  href?: string;
  /** How many new things wait there. True shows a dot without a number. */
  badge?: number | boolean;
}

export interface BottomTabBarProps {
  /** Three to five tabs. */
  items: BottomTabBarItem[];
  /** The id of the current tab, when you control it. */
  value?: string;
  /** The id of the current tab at the start. */
  defaultValue?: string;
  /** Called when someone chooses another tab. To route in your app, call preventDefault on the event. */
  onValueChange?: (id: string, event: React.MouseEvent<HTMLElement>) => void;
  /** Called when someone presses the current tab again, after the page started to scroll to its top. */
  onReselect?: (id: string) => void;
  /** Leaves while people read down, and comes back when they scroll up. */
  hideOnScroll?: boolean;
  /** The name of the bar for screen readers. */
  label?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

/** How far the page has to be from its top before pressing the tab again is useful. */
const FAR = 80;
const findScroller = (element: HTMLElement | null): HTMLElement | null =>
  !element || element === document.body || element === document.documentElement ? null : /auto|scroll/.test(getComputedStyle(element).overflowY) ? element : findScroller(element.parentElement);
const scrollerOf = (element: HTMLElement | null) => findScroller(element?.parentElement ?? null) ?? document.documentElement;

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

function Badge({ badge }: { badge?: number | boolean }) {
  if (!badge) return null;
  const count = typeof badge === "number" ? (badge > 99 ? "99+" : String(badge)) : "";
  return (
    <span
      key={count}
      aria-hidden="true"
      className={`absolute left-1/2 top-0 ml-1 grid place-items-center rounded-full bg-[var(--danger-solid)] text-[11px] font-medium leading-none text-white tabular-nums ring-2 ring-[var(--surface)] motion-safe:transition-[scale] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.34,1.6,0.64,1)] motion-safe:starting:scale-0 ${count ? "h-[18px] min-w-[18px] px-1" : "ml-2 mt-0.5 size-2.5"}`}
    >
      {count}
    </span>
  );
}

/** Scrolls to a place step by step and returns how to stop it. The smooth scrolling of the browser would swallow a turn of the wheel. */
function ride(box: HTMLElement, goal: () => number, still: boolean) {
  const from = box.scrollTop;
  const begin = performance.now();
  let frame = 0;
  const step = (now: number) => {
    const part = still ? 1 : Math.min(1, Math.max(0, (now - begin) / 400));
    box.scrollTo({ top: from + (goal() - from) * (1 - (1 - part) ** 3), behavior: "instant" });
    if (part < 1) frame = requestAnimationFrame(step);
  };
  step(begin);
  return () => cancelAnimationFrame(frame);
}

export function BottomTabBar({ items, value, defaultValue, onValueChange, onReselect, hideOnScroll = true, label = "Main menu", className = "" }: BottomTabBarProps) {
  const [current, setCurrent] = useValue(value, defaultValue ?? items[0]?.id);
  const [hidden, setHidden] = React.useState(false);
  const [far, setFar] = React.useState(false);
  const navRef = React.useRef<HTMLElement>(null);
  const still = useReducedMotion();
  /* Stops the ride to the top. Whoever scrolls by hand always wins. */
  const stop = React.useRef(() => {});
  const at = items.findIndex((item) => item.id === current);

  React.useEffect(() => {
    const page = scrollerOf(navRef.current);
    const target = page === document.documentElement ? window : page;
    /* Where the page is, and where it last changed its direction. */
    const last = { at: page.scrollTop, turn: page.scrollTop, down: false };
    const update = () => {
      const now = page.scrollTop;
      const down = now > last.at;
      if (down !== last.down) Object.assign(last, { turn: last.at, down });
      last.at = now;
      setFar(now > FAR);
      const end = now + page.clientHeight > page.scrollHeight - 24;
      if (now < 24 || end || (!down && last.turn - now > 8)) setHidden(false);
      else if (down && now - last.turn > 24 && !navRef.current?.querySelector(":focus-visible")) setHidden(true);
    };
    const halt = () => stop.current();
    const hands = ["wheel", "pointerdown", "keydown"];
    target.addEventListener("scroll", update, { passive: true });
    hands.forEach((name) => target.addEventListener(name, halt, { passive: true }));
    return () => {
      target.removeEventListener("scroll", update);
      hands.forEach((name) => target.removeEventListener(name, halt));
    };
  }, []);

  const press = (item: BottomTabBarItem, event: React.MouseEvent<HTMLElement>) => {
    if (item.href && (event.metaKey || event.ctrlKey || event.shiftKey)) return;
    if (item.id !== current) {
      setCurrent(item.id);
      onValueChange?.(item.id, event);
      return;
    }
    event.preventDefault();
    stop.current();
    stop.current = ride(scrollerOf(navRef.current), () => 0, !!still);
    onReselect?.(item.id);
  };

  return (
    /* Stays at the foot of the area it scrolls with, and keeps its place at the very end. */
    <nav ref={navRef} aria-label={label} onFocus={() => setHidden(false)} className={`pointer-events-none sticky bottom-0 z-10 w-full overflow-hidden pt-8 text-fg ${className}`}>
      <div
        className={`pointer-events-auto rounded-t-[22px] pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-card)] [background:linear-gradient(var(--surface),var(--surface))_var(--bg)] motion-safe:transition-[translate] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${hidden && hideOnScroll ? "translate-y-[calc(100%+32px)]" : ""}`}
      >
        <ul className="relative flex px-2 py-1.5">
          {at >= 0 && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-2 top-1.5">
              <span style={{ width: `${100 / items.length}%`, transform: `translateX(${at * 100}%)` }} className="flex justify-center motion-safe:transition-transform motion-safe:duration-[420ms] motion-safe:ease-[cubic-bezier(0.34,1.3,0.64,1)]">
                <span className="mt-1 h-7 w-14 rounded-full bg-select-soft" />
              </span>
            </span>
          )}
          {items.map((item) => {
            const on = item.id === current;
            const up = on && far;
            const news = typeof item.badge === "number" ? (item.badge > 0 ? `, ${item.badge} new` : "") : item.badge ? ", something new" : "";
            const shared = {
              onClick: (event: React.MouseEvent<HTMLElement>) => press(item, event),
              className: `relative flex w-full cursor-pointer flex-col items-center gap-1 rounded-[16px] pb-1 pt-1 text-[11px] font-medium leading-4 transition-[color,scale] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-select motion-safe:active:scale-95 ${on ? "text-select-text" : "text-fg-muted hover:text-fg"}`,
              children: (
                <>
                  {/* Away from the top, the current tab shows what pressing it again does. */}
                  <span aria-hidden="true" className="h-7 w-14 overflow-hidden rounded-full">
                    <span className={`block motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] [&>span]:grid [&>span]:h-7 [&>span]:place-items-center [&_svg]:size-5 ${up ? "-translate-y-7" : ""}`}>
                      <span>{item.icon}</span>
                      <span><ArrowUp /></span>
                    </span>
                  </span>
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                  <span className="sr-only">{`${news}${up ? ", press to go to the top" : ""}`}</span>
                  <Badge badge={item.badge} />
                </>
              ),
            };
            return (
              <li key={item.id} className="min-w-0 flex-1">
                {item.href ? <a href={item.href} aria-current={on ? "page" : undefined} {...shared} /> : <button type="button" aria-current={on ? "page" : undefined} {...shared} />}
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

"use client";

import * as React from "react";
import { ChevronRight, PanelLeft } from "lucide-react";
import { animate, useReducedMotion } from "motion/react";

export interface SidebarNavItem {
  /** A unique name for this item. */
  id: string;
  /** The text of the item. */
  label: string;
  /** Where it leads. Without it, the item is a button. */
  href?: string;
  /** An icon. It is all that stays when the menu is folded. */
  icon?: React.ReactNode;
  /** How many things wait there. */
  count?: number;
  /** Items below this one. They make it a group that opens and closes, one level deep. */
  children?: SidebarNavItem[];
}

export interface SidebarNavSection {
  /** A unique name for this section. */
  id: string;
  /** A small heading. */
  label?: string;
  items: SidebarNavItem[];
}

export interface SidebarNavProps {
  /** The menu, in sections. */
  sections: SidebarNavSection[];
  /** The id of the current item, when you control it. */
  value?: string;
  /** The id of the current item at the start. */
  defaultValue?: string;
  /** Called when someone chooses an item. To route in your app, call preventDefault on the event. */
  onValueChange?: (id: string, event: React.MouseEvent<HTMLElement>) => void;
  /** Shows only icons, when you control it. */
  folded?: boolean;
  /** Starts with only icons. */
  defaultFolded?: boolean;
  /** Called when the menu folds or opens. */
  onFoldedChange?: (folded: boolean) => void;
  /** The ids of the groups that are open at the start. Without it, the group with the current item is. */
  defaultOpen?: string[];
  /** The name at the top. */
  title?: string;
  /** The name of the menu for screen readers. */
  label?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const ROW = "relative z-10 flex min-h-9 w-full cursor-pointer items-start overflow-hidden rounded-[10px] text-left text-[13px] transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-select";
const total = (item: SidebarNavItem) => (item.count ?? 0) + (item.children ?? []).reduce((sum, child) => sum + (child.count ?? 0), 0);
/** Opens in another tab or window, so this page stays where it is. */
const opensElsewhere = (event: React.MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey;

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

/** Keeps the marker on one row: it glides to a new row, and stays on it while others fold around it. */
function useMarker(target: string | undefined) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const markRef = React.useRef<HTMLSpanElement>(null);
  const shown = React.useRef<{ top: number; height: number } | null>(null);
  const away = React.useRef(0);
  const still = useReducedMotion();
  React.useLayoutEffect(() => {
    const [list, mark] = [listRef.current, markRef.current];
    if (!list || !mark) return;
    const row = target === undefined ? null : list.querySelector<HTMLElement>(`[data-row="${CSS.escape(target)}"]`);
    mark.style.opacity = row ? "1" : "0";
    if (!row) {
      shown.current = null;
      return;
    }
    const from = still ? null : shown.current;
    away.current = from ? 1 : 0;
    const place = () => {
      const mix = (to: number, start = to) => to + (start - to) * away.current;
      shown.current = { top: mix(row.offsetTop, from?.top), height: mix(row.offsetHeight, from?.height) };
      mark.style.transform = `translateY(${shown.current.top}px)`;
      mark.style.height = `${shown.current.height}px`;
    };
    place();
    const glide = from && animate(1, 0, { type: "spring", stiffness: 420, damping: 36, onUpdate: (left) => { away.current = left; place(); } });
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => {
      if (glide) glide.stop();
      observer.disconnect();
    };
  }, [target, still]);
  return { listRef, markRef };
}

interface RowProps {
  item: SidebarNavItem;
  current: boolean;
  folded: boolean;
  /** Set for a group: says if it is open. */
  open?: boolean;
  /** The current item is inside this closed group. */
  holds?: boolean;
  onPress: (event: React.MouseEvent<HTMLElement>) => void;
}

function Row({ item, current, folded, open, holds = false, onPress }: RowProps) {
  const count = open === false ? total(item) : (item.count ?? 0);
  const lit = current || holds;
  const inside = (
    <>
      <span className="relative grid h-9 w-10 shrink-0 place-items-center [&_svg]:size-[18px]">
        {item.icon}
        {count > 0 && item.icon && <span aria-hidden="true" className={`absolute right-1.5 top-1.5 size-2 rounded-full bg-select ring-2 ring-[var(--surface)] motion-safe:transition-[scale] motion-safe:duration-300 ${folded ? "" : "scale-0"}`} />}
      </span>
      {/* Keeps its width, so the words do not wrap again while the menu folds. */}
      <span className={`flex w-[180px] shrink-0 items-start gap-2 py-2 pr-3 leading-5 transition-opacity duration-200 ${folded ? "opacity-0" : ""}`}>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {item.label}
          {holds && <span className="sr-only">, has the current page</span>}
        </span>
        {count > 0 && <span className="shrink-0 text-[12px] opacity-80"><RollingText text={String(count)} /></span>}
        {open !== undefined && <ChevronRight aria-hidden="true" className={`mt-0.5 size-4 shrink-0 text-fg-subtle motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "rotate-90" : ""}`} />}
      </span>
    </>
  );
  const shared = { "data-row": item.id, onClick: onPress, className: `${ROW} ${lit ? "font-medium text-select-text" : "text-fg-muted hover:bg-fg/[0.04] hover:text-fg"}` };
  if (item.href && open === undefined) return <a href={item.href} aria-current={current ? "page" : undefined} {...shared}>{inside}</a>;
  return <button type="button" aria-current={current ? "page" : undefined} aria-expanded={open} {...shared}>{inside}</button>;
}

export function SidebarNav({
  sections,
  value,
  defaultValue,
  onValueChange,
  folded,
  defaultFolded = false,
  onFoldedChange,
  defaultOpen,
  title,
  label = "Main menu",
  className = "",
}: SidebarNavProps) {
  const [current, setCurrent] = useValue(value, defaultValue);
  const [small, setSmall] = useValue(folded, defaultFolded, onFoldedChange);
  const groupOf = (id: string | undefined) => sections.flatMap((section) => section.items).find((item) => item.children?.some((child) => child.id === id));
  const [open, setOpen] = React.useState(() => defaultOpen ?? [groupOf(current)?.id].filter((id) => id !== undefined));
  /* The name beside a folded icon: the row it belongs to, and how far down it is. */
  const [tip, setTip] = React.useState<{ id: string; top: number } | null>(null);
  const rootRef = React.useRef<HTMLElement>(null);

  const group = groupOf(current);
  /* In a closed group the marker waits on the group itself, so people always see where they are. */
  const { listRef, markRef } = useMarker(group && (small || !open.includes(group.id)) ? group.id : current);
  const named = tip && sections.flatMap((section) => section.items).find((item) => item.id === tip.id);

  const choose = (item: SidebarNavItem, event: React.MouseEvent<HTMLElement>) => {
    if (item.href && opensElsewhere(event)) return;
    setCurrent(item.id);
    onValueChange?.(item.id, event);
  };
  const toggle = (id: string) => {
    /* There is no room for a group between icons, so the menu opens with it. */
    if (small) setSmall(false);
    setTip(null);
    setOpen(small ? [...open.filter((entry) => entry !== id), id] : open.includes(id) ? open.filter((entry) => entry !== id) : [...open, id]);
  };
  const point = (event: React.SyntheticEvent) => {
    const row = (event.target as Element).closest<HTMLElement>("[data-row]");
    const root = rootRef.current;
    if (!small || !row || !root) return;
    setTip({ id: row.dataset.row ?? "", top: row.getBoundingClientRect().top - root.getBoundingClientRect().top + 18 });
  };
  const walk = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") setTip(null);
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].filter((row) => !row.closest("[inert]"));
    const here = rows.indexOf(event.target as HTMLElement);
    if (here < 0) return;
    const [row, expanded] = [rows[here], rows[here].getAttribute("aria-expanded")];
    const next = { ArrowDown: here + 1, ArrowUp: here - 1, Home: 0, End: rows.length - 1 }[event.key];
    if (next !== undefined) rows[Math.min(rows.length - 1, Math.max(0, next))].focus();
    else if ((event.key === "ArrowRight" && expanded === "false") || (event.key === "ArrowLeft" && expanded === "true")) toggle(row.dataset.row ?? "");
    else if (event.key === "ArrowLeft") rows.find((entry) => entry.dataset.row === groupOf(row.dataset.row)?.id)?.focus();
    else return;
    event.preventDefault();
  };

  return (
    <nav
      ref={rootRef}
      aria-label={label}
      className={`relative flex max-w-full flex-col rounded-[22px] bg-surface py-2.5 text-left text-fg shadow-[var(--shadow-card)] motion-safe:transition-[width] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${small ? "w-[60px]" : "w-60"} ${className}`}
    >
      <div className="flex h-9 shrink-0 items-center justify-end overflow-hidden px-2.5">
        <p className={`min-w-0 flex-1 truncate pl-3 text-[14px] font-medium transition-opacity duration-200 ${small ? "opacity-0" : ""}`}>{title}</p>
        <button
          type="button"
          aria-expanded={!small}
          aria-label={small ? "Show the names" : "Fold to icons"}
          onClick={() => {
            setTip(null);
            setSmall(!small);
          }}
          className="grid h-9 w-10 shrink-0 cursor-pointer place-items-center rounded-[10px] text-fg-muted transition-colors outline-none hover:bg-fg/[0.04] hover:text-fg focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-select"
        >
          <PanelLeft aria-hidden="true" className="size-[18px]" />
        </button>
      </div>
      <div onScroll={() => setTip(null)} className="mt-1 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2.5 [scrollbar-width:none]">
        <div
          ref={listRef}
          onKeyDown={walk}
          onPointerOver={(event) => event.pointerType === "mouse" && point(event)}
          onPointerLeave={() => setTip(null)}
          onFocus={point}
          onBlur={() => setTip(null)}
          className="relative"
        >
          <span ref={markRef} aria-hidden="true" className="absolute inset-x-0 top-0 rounded-[10px] bg-select-soft opacity-0" />
          {sections.length === 0 && <p className="px-3 py-2 text-[13px] text-fg-muted">Nothing here yet</p>}
          {sections.map((section, index) => (
            <div key={section.id} role="group" aria-label={section.label}>
              {section.label ? (
                <p aria-hidden="true" className={`w-[220px] truncate px-3 pb-1 text-[12px] leading-4 text-fg-subtle transition-opacity duration-200 ${index ? "pt-4" : "pt-1"} ${small ? "opacity-0" : ""}`}>{section.label}</p>
              ) : (
                index > 0 && <div className="h-3" />
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const spread = !small && open.includes(item.id);
                  if (!item.children) return <li key={item.id}><Row item={item} current={item.id === current} folded={small} onPress={(event) => choose(item, event)} /></li>;
                  return (
                    <li key={item.id}>
                      <Row item={item} current={false} folded={small} open={spread} holds={!spread && group?.id === item.id} onPress={() => toggle(item.id)} />
                      <div className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${spread ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                        <ul inert={!spread} className="min-h-0 overflow-hidden">
                          {item.children.map((child) => (
                            <li key={child.id} className="pt-0.5"><Row item={child} current={child.id === current} folded={small} onPress={(event) => choose(child, event)} /></li>
                          ))}
                        </ul>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {small && named && (
        <span
          aria-hidden="true"
          style={{ top: tip.top }}
          className="pointer-events-none absolute left-full z-20 ml-2 w-max max-w-48 -translate-y-1/2 rounded-[10px] bg-inverse px-2.5 py-1.5 text-[12px] font-medium leading-4 text-inverse-fg shadow-[var(--shadow-overlay)] motion-safe:transition-[top,opacity] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:starting:opacity-0"
        >
          {named.label}
          {total(named) > 0 && <span className="ml-1.5 tabular-nums opacity-65">{total(named)}</span>}
        </span>
      )}
    </nav>
  );
}

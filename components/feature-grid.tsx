"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

export interface FeatureGridItem {
  id: string;
  title: string;
  /** One or two sentences about what it does. */
  text: string;
  /** Says it differently for some people, by the id of the audience. */
  textFor?: Record<string, string>;
  /** A small icon. */
  icon?: React.ReactNode;
  /** A quiet picture. It shows while the tile is the largest one. */
  picture?: React.ReactNode;
  /** A small thing people can really use. The tile grows to show it, and it is only there while the tile is open. */
  demo?: React.ReactNode;
}

export interface FeatureGridAudience {
  id: string;
  /** Who they are, in one or two words. */
  label: string;
  /** The ids of the features, the most useful one first. It gets the largest tile. The ones you leave out follow after these. */
  order: string[];
}

export interface FeatureGridProps {
  /** The features. Five to seven work best. */
  items: FeatureGridItem[];
  /** The kinds of people who read this. Without them, there is no choice and the given order counts. */
  audiences?: FeatureGridAudience[];
  /** The id of the chosen audience, when you control it. */
  value?: string;
  /** The id of the audience it starts with. */
  defaultValue?: string;
  /** Called with the id of the audience someone chose. */
  onValueChange?: (id: string) => void;
  /** The id of the feature that starts open. */
  defaultOpen?: string | null;
  /** Called with the id of the feature someone opened, or null when they closed it. */
  onOpenChange?: (id: string | null) => void;
  /** The question above the choice. */
  label?: string;
  /** The level of the titles as headings, so they fit the rest of the page. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const GLIDE = { type: "spring", stiffness: 280, damping: 32 } as const;
const NOBODY: FeatureGridAudience[] = [];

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

type Shape = "large" | "full" | "wide" | "small" | "open";
const SHAPES: Record<Shape, string> = {
  large: "@[520px]:col-span-2 @[520px]:row-span-2",
  full: "@[520px]:col-span-3",
  wide: "@[520px]:col-span-2",
  small: "",
  open: "@[520px]:order-1 @[520px]:col-span-3",
};

/** Fills rows of three without a hole. */
const rowsOf = (count: number): Shape[] => Array.from({ length: count }, (_, index) => (index || count % 3 === 0 ? "small" : count % 3 === 1 ? "full" : "wide"));
/** The largest tile first. */
const shapesFor = (count: number): Shape[] => (count < 3 ? rowsOf(count) : ["large", "small", "small", ...rowsOf(count - 3)]);

/** The height of what is inside, so the room around it can follow slowly. */
function useHeight() {
  const ref = React.useRef<HTMLUListElement>(null);
  const [height, setHeight] = React.useState<number>();
  React.useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setHeight(Math.ceil(entry.borderBoxSize[0].blockSize)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, height] as const;
}

export function FeatureGrid({ items, audiences = NOBODY, value, defaultValue, onValueChange, defaultOpen = null, onOpenChange, label = "What matters to you?", headingLevel = 3, className = "" }: FeatureGridProps) {
  const [chosen, choose] = useValue<string | undefined>(value, defaultValue, (id) => id !== undefined && onValueChange?.(id));
  const [openId, setOpenId] = React.useState(defaultOpen);
  const [said, setSaid] = React.useState("");
  const [gridRef, height] = useHeight();
  const baseId = React.useId();
  const Heading = `h${headingLevel}` as const;

  const audience = audiences.find((entry) => entry.id === chosen) ?? audiences[0];
  const sorted = (who = audience) => {
    const first = [...new Set(who?.order)].flatMap((id) => items.find((item) => item.id === id) ?? []);
    return [...first, ...items.filter((item) => !first.includes(item))];
  };
  const tiles = sorted();
  const at = tiles.findIndex((item) => item.id === openId && item.demo);
  /* An open tile takes the whole row it is in. Its neighbors go below it, so no row has a hole. */
  const above = at < 0 ? 0 : at - (at % 3);
  const below = rowsOf(tiles.length - above - 1);
  const shapes: Shape[] = at < 0 ? shapesFor(tiles.length) : [...rowsOf(above), ...below.slice(0, at - above), "open", ...below.slice(at - above)];

  const show = (id: string | null) => {
    setOpenId(id);
    onOpenChange?.(id);
  };
  const pick = (who: FeatureGridAudience) => {
    choose(who.id);
    setSaid(`For ${who.label}: ${sorted(who).slice(0, 3).map((item) => item.title).join(", ")} first`);
  };
  /* The arrow keys go to the nearest tile on that side, whatever its size. */
  const walk = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const from = event.target as HTMLElement;
    if (event.key === "Escape" && openId) {
      event.stopPropagation();
      /* The demo goes away, and the focus may be in it. */
      gridRef.current?.querySelector<HTMLElement>(`[data-tile="${CSS.escape(openId)}"]`)?.focus();
      show(null);
      return;
    }
    const side = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (!side || !from.dataset.tile) return;
    event.preventDefault();
    const boxOf = (tile: Element) => tile.closest("li")!.getBoundingClientRect();
    const here = boxOf(from);
    const next = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-tile]")]
      .filter((tile) => tile !== from)
      .map((tile) => {
        const box = boxOf(tile);
        /* How far away it begins on that side, and how far it is off to the other side. */
        const ahead = side[0] > 0 ? box.left - here.right : side[0] < 0 ? here.left - box.right : side[1] > 0 ? box.top - here.bottom : here.top - box.bottom;
        const off = side[0] ? Math.abs(box.top - here.top) : Math.abs(box.left - here.left);
        return { tile, ahead, far: ahead * 3 + off };
      })
      .filter(({ ahead }) => ahead > -1)
      .sort((a, b) => a.far - b.far)[0];
    next?.tile.focus();
  };

  return (
    <MotionConfig reducedMotion="user" transition={GLIDE}>
      <div className={`@container w-full min-w-0 text-left text-fg ${className}`}>
        {audiences.length > 1 && (
          <fieldset className="mb-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <legend className="float-left mr-3 text-[13px] leading-8 text-fg-muted">{label}</legend>
            <div className="flex flex-wrap rounded-[18px] bg-subtle p-0.5">
              {audiences.map((entry) => (
                <label key={entry.id} className={`relative isolate cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] font-medium leading-5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-select ${entry.id === audience.id ? "" : "text-fg-muted hover:text-fg"}`}>
                  <input type="radio" name={baseId} checked={entry.id === audience.id} onChange={() => pick(entry)} className="absolute inset-0 cursor-pointer opacity-0" />
                  {entry.id === audience.id && <motion.span layoutId={`${baseId}-who`} style={{ borderRadius: 99 }} className="absolute inset-0 -z-10 bg-[var(--raised)] shadow-[var(--shadow-card)]" />}
                  {entry.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {items.length === 0 && <p className="text-[13px] text-fg-muted">Nothing to show yet</p>}

        <div style={{ height }} className="motion-safe:transition-[height] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]">
          <ul ref={gridRef} onKeyDown={walk} className="grid auto-rows-[minmax(132px,auto)] grid-cols-1 gap-3 @[520px]:grid-cols-3">
            {tiles.map((item, index) => {
              const shape = shapes[index];
              const open = shape === "open";
              const text = (audience && item.textFor?.[audience.id]) ?? item.text;
              const picture = shape === "large" && item.picture;
              return (
                <li key={item.id} className={`group relative min-w-0 ${SHAPES[shape]} ${at >= 0 && index >= above && !open ? "@[520px]:order-2" : ""}`}>
                  <motion.span aria-hidden="true" layout style={{ borderRadius: 20 }} className="absolute inset-0 bg-surface shadow-[var(--shadow-card)]" />
                  {item.demo && (
                    /* One button for both ways, so the focus stays. It covers the closed tile and shrinks to the corner of the open one. */
                    <button
                      type="button"
                      data-tile={item.id}
                      aria-label={`${item.title}, try it`}
                      aria-expanded={open}
                      aria-describedby={`${baseId}-${item.id}`}
                      onClick={() => show(open ? null : item.id)}
                      className={`absolute z-10 cursor-pointer ${open ? "right-2.5 top-2.5 size-8 rounded-full" : "inset-0 rounded-[20px]"} ${FOCUS}`}
                    >
                      <span aria-hidden="true" className={`absolute grid size-8 place-items-center rounded-full text-fg-muted transition-colors ${open ? "inset-0 hover:bg-subtle hover:text-fg" : `right-2.5 top-2.5 group-hover:text-select-text ${picture ? "@[520px]:right-5 @[520px]:top-5 @[520px]:bg-[var(--raised)]" : ""}`}`}>
                        <Plus className={`size-4 motion-safe:transition-transform motion-safe:duration-300 ${open ? "rotate-45" : ""}`} />
                      </span>
                    </button>
                  )}
                  <motion.div layout="position" className={`relative flex h-full flex-col p-4 ${open ? "gap-4 @[520px]:flex-row" : "gap-3"}`}>
                    {picture && <div className="hidden min-h-0 flex-1 overflow-hidden rounded-[12px] bg-subtle motion-safe:transition-opacity motion-safe:delay-150 motion-safe:duration-300 motion-safe:starting:opacity-0 @[520px]:block">{picture}</div>}
                    <div className={`flex flex-col gap-3 ${open ? "@[520px]:w-[36%] @[520px]:shrink-0" : `flex-1 justify-between ${picture ? "@[520px]:flex-none" : ""}`}`}>
                      {item.icon && (
                        <span aria-hidden="true" className={`text-fg-muted transition-colors [&_svg]:size-[18px] ${open ? "text-select-text" : ""} ${picture ? "@[520px]:hidden" : ""}`}>
                          {item.icon}
                        </span>
                      )}
                      <div className="[overflow-wrap:anywhere]">
                        <Heading className="text-[14px] font-medium leading-5">{item.title}</Heading>
                        <p id={`${baseId}-${item.id}`} key={text} className="mt-0.5 text-pretty text-[13px] leading-[18px] text-fg-muted motion-safe:transition-opacity motion-safe:duration-500 motion-safe:starting:opacity-0">
                          {text}
                        </p>
                      </div>
                    </div>
                    {open && <div className="min-w-0 flex-1 rounded-[14px] bg-subtle p-3 motion-safe:transition-opacity motion-safe:delay-150 motion-safe:duration-300 motion-safe:starting:opacity-0 @[520px]:mr-9">{item.demo}</div>}
                  </motion.div>
                </li>
              );
            })}
          </ul>
        </div>
        <p role="status" className="sr-only">
          {said}
        </p>
      </div>
    </MotionConfig>
  );
}

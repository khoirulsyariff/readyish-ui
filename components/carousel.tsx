"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useReducedMotion } from "motion/react";

export interface CarouselItem {
  id: string;
  /** The name of the slide. It stands under the slides and is read by screen readers. */
  label: string;
  content: React.ReactNode;
}

export interface CarouselProps {
  /** The slides, in order. */
  items: CarouselItem[];
  /** Says what the slides are about. */
  label: string;
  /** The slide in the middle, counted from 0, when you control it. */
  index?: number;
  /** The slide it starts with. */
  defaultIndex?: number;
  /** Called when another slide comes to rest in the middle. */
  onIndexChange?: (index: number) => void;
  /** How much of the slides on both sides stays visible, in pixels. */
  peek?: number;
  /** The space between slides, in pixels. */
  gap?: number;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";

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

export function Carousel({ items, label, index, defaultIndex = 0, onIndexChange, peek = 36, gap = 12, className = "" }: CarouselProps) {
  const [value, setValue] = useValue(index, defaultIndex, onIndexChange);
  const last = Math.max(0, items.length - 1);
  const current = Math.max(0, Math.min(last, value));
  /* The position between slides while they move, such as 1.4. */
  const [at, setAt] = React.useState(current);
  /* While someone drags, the slides must not snap. */
  const [loose, setLoose] = React.useState(false);
  const reduced = useReducedMotion();
  const viewRef = React.useRef<HTMLDivElement>(null);
  const pullRef = React.useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const settleRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const readyRef = React.useRef(false);
  const near = Math.max(0, Math.min(last, Math.round(at)));

  const stepOf = (view: HTMLElement) => view.clientWidth - peek * 2 + gap;
  const scrollTo = React.useCallback(
    (target: number, smooth: boolean) => {
      const view = viewRef.current;
      view?.scrollTo({ left: target * (view.clientWidth - peek * 2 + gap), behavior: smooth ? "smooth" : "instant" });
    },
    [peek, gap]
  );
  React.useEffect(() => {
    const view = viewRef.current;
    if (!view || pullRef.current) return;
    if (Math.abs(view.scrollLeft / (view.clientWidth - peek * 2 + gap) - current) > 0.02) scrollTo(current, readyRef.current && !reduced);
    readyRef.current = true;
  }, [current, scrollTo, reduced, peek, gap]);
  React.useEffect(() => () => clearTimeout(settleRef.current), []);

  const go = (target: number) => {
    const next = Math.max(0, Math.min(last, target));
    if (next !== value) setValue(next);
    scrollTo(next, !reduced);
  };
  const handleScroll = () => {
    const view = viewRef.current;
    if (!view) return;
    const now = view.scrollLeft / stepOf(view);
    setAt(now);
    clearTimeout(settleRef.current);
    /* The slide counts once it has come to rest, not while others pass by. */
    settleRef.current = setTimeout(() => {
      if (pullRef.current) return;
      const next = Math.max(0, Math.min(last, Math.round(now)));
      setLoose(false);
      if (next !== value) setValue(next);
    }, 120);
  };

  const pullSlides = {
    /* Touch scrolls by itself. This is for a mouse. */
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === "mouse" && event.button === 0 && viewRef.current) pullRef.current = { x: event.clientX, from: viewRef.current.scrollLeft, moved: false };
    },
    onPointerMove: (event: React.PointerEvent) => {
      const pull = pullRef.current;
      if (!pull || !viewRef.current) return;
      if (!pull.moved && Math.abs(event.clientX - pull.x) < 5) return;
      if (!pull.moved) event.currentTarget.setPointerCapture(event.pointerId);
      pull.moved = true;
      setLoose(true);
      viewRef.current.scrollLeft = pull.from - (event.clientX - pull.x);
    },
    onPointerUp: (event: React.PointerEvent) => {
      const pull = pullRef.current;
      pullRef.current = null;
      if (!pull?.moved) return;
      const way = event.clientX - pull.x;
      /* A short pull is enough to turn one slide. */
      go(Math.abs(way) > 40 && near === current ? current - Math.sign(way) : near);
    },
    onPointerCancel: () => {
      pullRef.current = null;
    },
  };
  const skim = (event: React.PointerEvent) => {
    const view = viewRef.current;
    const box = event.currentTarget.getBoundingClientRect();
    if (!view || !pullRef.current) return;
    const share = Math.max(0, Math.min(1, (event.clientX - box.left - 12) / (box.width - 24)));
    view.scrollLeft = share * last * stepOf(view);
  };
  const release = () => {
    if (!pullRef.current) return;
    pullRef.current = null;
    const view = viewRef.current;
    go(view ? Math.round(view.scrollLeft / stepOf(view)) : near);
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    const next = { ArrowRight: current + 1, ArrowUp: current + 1, ArrowLeft: current - 1, ArrowDown: current - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    go(next);
  };

  if (!items.length) return null;
  const arrow = `grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-fg transition-[background-color,opacity] duration-200 hover:bg-muted aria-disabled:opacity-40 aria-disabled:hover:bg-subtle motion-safe:active:scale-[0.97] ${FOCUS}`;
  return (
    <section aria-roledescription="carousel" aria-label={label} className={`@container w-full min-w-0 text-left text-fg ${className}`}>
      <div
        ref={viewRef}
        onScroll={handleScroll}
        {...pullSlides}
        style={{ gap, paddingInline: peek, scrollPaddingInline: peek, maskImage: `linear-gradient(90deg, transparent, #000 ${peek}px, #000 calc(100% - ${peek}px), transparent)` }}
        className={`flex overflow-x-auto overscroll-x-contain [scrollbar-width:none] ${items.length > 1 ? (loose ? "cursor-grabbing select-none" : "cursor-grab snap-x snap-mandatory") : ""}`}
      >
        {items.map((item, slide) => {
          const away = Math.min(1, Math.abs(slide - at));
          return (
            <div
              key={item.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${slide + 1} of ${items.length}, ${item.label}`}
              inert={slide !== near}
              style={{ "--size": 1 - away * 0.06, opacity: 1 - away * 0.4 } as React.CSSProperties}
              className="min-w-0 shrink-0 basis-full snap-center motion-safe:[scale:var(--size)]"
            >
              {item.content}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="min-w-0 basis-full text-[13px] leading-[18px] @sm:flex-1 @sm:basis-0">
          <span key={near} className="block truncate font-medium motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:starting:translate-y-1.5 motion-safe:starting:opacity-0">
            {items[near].label}
          </span>
          <span className="text-[12px] tabular-nums text-fg-muted">
            {near + 1} of {items.length}
          </span>
        </p>
        <button type="button" aria-label="Previous slide" aria-disabled={current === 0} onClick={() => go(current - 1)} className={arrow}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        {/* Drag along the dots to skim through the slides. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Slide of ${label}`}
          aria-valuemin={1}
          aria-valuemax={items.length}
          aria-valuenow={current + 1}
          aria-valuetext={`${current + 1} of ${items.length}, ${items[current].label}`}
          onKeyDown={handleKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pullRef.current = { x: event.clientX, from: 0, moved: true };
            setLoose(true);
            skim(event);
          }}
          onPointerMove={skim}
          onPointerUp={release}
          onPointerCancel={release}
          className={`flex h-9 shrink-0 cursor-pointer touch-none items-center gap-1.5 rounded-full px-3 ${FOCUS}`}
        >
          {items.map((item, dot) => {
            const close = Math.max(0, 1 - Math.abs(dot - at));
            return (
              <span key={item.id} aria-hidden="true" style={{ width: 6 + close * 14 }} className="relative h-1.5 overflow-hidden rounded-full bg-track-strong">
                <span style={{ opacity: close }} className="absolute inset-0 bg-fg" />
              </span>
            );
          })}
        </div>
        <button type="button" aria-label="Next slide" aria-disabled={current === last} onClick={() => go(current + 1)} className={arrow}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      <p role="status" className="sr-only">
        {`${current + 1} of ${items.length}, ${items[current].label}`}
      </p>
    </section>
  );
}

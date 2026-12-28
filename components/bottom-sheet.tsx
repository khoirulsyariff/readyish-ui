"use client";

import * as React from "react";
import { X } from "lucide-react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { createPortal } from "react-dom";

export interface BottomSheetHeight {
  /** A unique name for this height. */
  id: string;
  /** How it is read out, such as "Half open". */
  label: string;
  /** The part of the window it covers, from 0 to 1. */
  size: number;
}

export interface BottomSheetProps {
  /** The heading of the sheet. */
  title: string;
  /** What the sheet holds. */
  children: React.ReactNode;
  /** The text on the button that opens it. Leave it out to open the sheet yourself. */
  label?: string;
  /** The heights it rests at, the lowest first. */
  heights?: BottomSheetHeight[];
  /** The id of the height, when you control it. */
  value?: string;
  /** The id of the height it opens at. Defaults to the lowest. */
  defaultValue?: string;
  /** Called with the id of the new height. */
  onValueChange?: (value: string) => void;
  /** Whether it is open, when you control it. */
  open?: boolean;
  /** Whether it is open at the start. */
  defaultOpen?: boolean;
  /** Called when it opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** The page behind it. It steps back as the sheet rises. */
  behind?: HTMLElement | null;
  /** A box to stay in instead of the window, such as a phone frame. Pass null until the box is there. */
  container?: HTMLElement | null;
  /** Extra classes for the button. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const HEIGHTS: BottomSheetHeight[] = [
  { id: "half", label: "Half open", size: 0.5 },
  { id: "full", label: "Fully open", size: 0.92 },
];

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

/** Makes the page behind smaller around the middle of the window. */
function stepBack(page: HTMLElement, part: number, middle = 0) {
  if (part <= 0) return ["transform", "transform-origin", "border-radius"].forEach((name) => page.style.removeProperty(name));
  page.style.transformOrigin = `50% ${middle}px`;
  page.style.transform = `scale(${1 - part * 0.07})`;
  page.style.borderRadius = `${part * 18}px`;
}

export function BottomSheet({
  title,
  children,
  label,
  heights = HEIGHTS,
  value,
  defaultValue = "",
  onValueChange,
  open,
  defaultOpen = false,
  onOpenChange,
  behind,
  container,
  className = "",
}: BottomSheetProps) {
  const [chosen, setChosen] = useValue(value, defaultValue, onValueChange);
  const [isOpen, setOpen] = useValue(open, defaultOpen, onOpenChange);
  const { layerRef, triggerRef, layerProps } = useLayer(isOpen, () => setOpen(false), container);
  const still = useReducedMotion();
  const titleId = React.useId();
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<{ id: number; from: number; y: number; moved: boolean; inside: boolean; trail: [number, number][] } | null>(null);
  const speedRef = React.useRef(0);

  const stops = heights.length ? heights : HEIGHTS;
  const level = Math.max(0, stops.findIndex((stop) => stop.id === chosen));
  const size = stops[level].size;
  const most = Math.max(...stops.map((stop) => stop.size));
  /* Both in pixels: how much of the sheet can be seen, and how high the window is. */
  const seen = useMotionValue(0);
  const room = useMotionValue(0);
  const y = useTransform(() => room.get() * most - seen.get());
  /* Lets the last lines come up into view at every height. */
  const hidden = useTransform(() => Math.max(0, room.get() * most - seen.get()));

  const settle = React.useCallback(
    (goal: number) => {
      const velocity = speedRef.current;
      speedRef.current = 0;
      return animate(seen, goal, still ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38, velocity });
    },
    [seen, still],
  );

  React.useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || container === null) return;
    if (isOpen) room.set(layer.clientHeight);
    const move = settle(isOpen ? room.get() * size : 0);
    const observer = new ResizeObserver(() => {
      if (!isOpen || layer.clientHeight === room.get() || !layer.clientHeight) return;
      room.set(layer.clientHeight);
      if (!dragRef.current) seen.jump(room.get() * size);
    });
    observer.observe(layer);
    return () => {
      move.stop();
      observer.disconnect();
    };
  }, [isOpen, size, container, layerRef, room, seen, settle]);

  /* The page behind gets smaller the higher the sheet stands. */
  React.useLayoutEffect(() => {
    if (!behind || still) return;
    const draw = () => {
      const part = room.get() ? Math.min(1, seen.get() / (room.get() * most)) : 0;
      stepBack(behind, part, room.get() / 2 + (container ? 0 : window.scrollY));
    };
    const off = seen.on("change", draw);
    draw();
    return () => {
      off();
      stepBack(behind, 0);
    };
  }, [behind, container, most, room, seen, still]);

  /** Moves by a number of pixels, up is positive. What the sheet cannot take scrolls its content, and the other way round. */
  const push = (pixels: number, inside: boolean) => {
    const body = bodyRef.current;
    const top = room.get() * most;
    if (!body) return;
    if (pixels < 0) {
      const scrolled = inside ? Math.max(pixels, -body.scrollTop) : 0;
      body.scrollTop += scrolled;
      return seen.set(Math.max(0, seen.get() + pixels - scrolled));
    }
    const rise = Math.min(pixels, Math.max(0, top - seen.get()));
    const rest = pixels - rise;
    const scrolls = inside && body.scrollTop + body.clientHeight < body.scrollHeight - 1;
    if (scrolls) body.scrollTop += rest;
    /* Above the highest place it follows only a little. */
    seen.set(seen.get() + rise + (scrolls ? 0 : rest * 0.2));
  };
  const letGo = () => {
    const drag = dragRef.current;
    const body = bodyRef.current;
    dragRef.current = null;
    if (!drag?.moved || !body) return;
    const recent = drag.trail.filter(([time]) => time > performance.now() - 90);
    const [first, last] = [recent[0], recent.at(-1)];
    const speed = first && last && last[0] > first[0] ? ((first[1] - last[1]) / (last[0] - first[0])) * 1000 : 0;
    const top = room.get() * most;
    if (drag.inside && seen.get() >= top - 1 && (body.scrollTop > 0 || speed > 0)) {
      if (seen.get() > top) settle(top);
      if (!still) animate(body.scrollTop, 0, { type: "inertia", velocity: speed, timeConstant: 300, onUpdate: (at) => !dragRef.current && (body.scrollTop = at) });
      return;
    }
    /* Where it would come to rest decides, not where it was let go. */
    const goal = seen.get() + speed * 0.18;
    const near = [0, ...stops.map((stop) => stop.size * room.get())].reduce((best, stop, index, all) => (Math.abs(stop - goal) < Math.abs(all[best] - goal) ? index : best), 0);
    speedRef.current = speed;
    if (near === 0) setOpen(false);
    else if (near - 1 === level) settle(size * room.get());
    else setChosen(stops[near - 1].id);
  };

  const layer = (
    <dialog ref={layerRef} aria-labelledby={titleId} {...layerProps} className={`${LAYER} open:block ${container ? "absolute z-20" : "fixed"}`}>
      <motion.div
        ref={sheetRef}
        style={{ y, height: `${most * 100}%` }}
        onPointerDown={(event) => {
          const inside = !!bodyRef.current?.contains(event.target as Node);
          if (event.button || (inside && event.pointerType === "mouse") || (event.target as Element).closest("[data-close]")) return;
          seen.stop();
          /* A quick pull leaves the sheet before it moves. Held here, a press still counts as a press. */
          if (event.pointerType === "mouse") (event.target as Element).setPointerCapture(event.pointerId);
          dragRef.current = { id: event.pointerId, from: event.clientY, y: event.clientY, moved: false, inside, trail: [] };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== event.pointerId) return;
          if (!drag.moved) {
            if (Math.abs(event.clientY - drag.from) < 5) return;
            drag.moved = true;
            /* From here on a button under the finger is not pressed any more. */
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          drag.trail.push([performance.now(), event.clientY]);
          push(drag.y - event.clientY, drag.inside);
          drag.y = event.clientY;
        }}
        onPointerUp={() => {
          if (dragRef.current && !dragRef.current.moved) settle(size * room.get());
          letGo();
        }}
        onPointerCancel={letGo}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[640px] touch-pinch-zoom flex-col rounded-t-[24px] bg-[var(--raised)] shadow-[var(--shadow-overlay)] after:absolute after:inset-x-0 after:top-full after:h-24 after:bg-[var(--raised)]"
      >
        <div className="shrink-0 cursor-grab select-none active:cursor-grabbing">
          <div
            data-first=""
            role="slider"
            tabIndex={0}
            aria-label="Height of the sheet"
            aria-orientation="vertical"
            aria-valuemin={1}
            aria-valuemax={stops.length}
            aria-valuenow={level + 1}
            aria-valuetext={stops[level].label}
            onClick={() => !dragRef.current && setChosen(stops[(level + 1) % stops.length].id)}
            onKeyDown={(event) => {
              const next = { ArrowUp: level + 1, ArrowRight: level + 1, ArrowDown: level - 1, ArrowLeft: level - 1, Home: 0, End: stops.length - 1 }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              if (stops[next]) setChosen(stops[next].id);
            }}
            className="group/bar mx-auto grid h-7 w-20 place-items-center rounded-full outline-none"
          >
            <span className={`h-1 w-9 rounded-full bg-track-strong transition-colors group-hover/bar:bg-[var(--fg-subtle)] group-focus-visible/bar:bg-select group-focus-visible/bar:ring-2 group-focus-visible/bar:ring-select group-focus-visible/bar:ring-offset-2 group-focus-visible/bar:ring-offset-[var(--raised)]`} />
          </div>
          <div className="flex items-start gap-2 px-5 pb-3">
            <h2 id={titleId} className="min-w-0 flex-1 pt-1 text-[16px] font-medium leading-6 [overflow-wrap:anywhere]">
              {title}
            </h2>
            <button type="button" data-close="" aria-label="Close" onClick={() => setOpen(false)} className={`-mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`}>
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
        <motion.div
          ref={bodyRef}
          tabIndex={0}
          role="group"
          aria-labelledby={titleId}
          style={{ paddingBottom: hidden }}
          onFocus={(event) => {
            const edge = layerRef.current?.getBoundingClientRect().bottom ?? 0;
            /* What the keyboard reaches must be in view. */
            if (event.target !== event.currentTarget && event.target.getBoundingClientRect().bottom > edge) setChosen(stops[stops.length - 1].id);
          }}
          className={`min-h-0 flex-1 touch-pinch-zoom overflow-y-auto overscroll-contain px-5 ${FOCUS} focus-visible:ring-inset`}
        >
          <div className="pb-[max(20px,env(safe-area-inset-bottom))]">{children}</div>
        </motion.div>
      </motion.div>
    </dialog>
  );
  return (
    <>
      <style href="arc-layer" precedence="default">{STILL}</style>
      {label && (
        <button ref={triggerRef} type="button" aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => setOpen(true)} className={`min-h-9 cursor-pointer rounded-full bg-[image:var(--grad-primary)] px-4 py-1.5 text-[13px] font-medium text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)] motion-safe:transition-[scale] motion-safe:active:scale-[0.97] ${FOCUS} focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] ${className}`}>
          {label}
        </button>
      )}
      {container ? createPortal(layer, container) : layer}
    </>
  );
}

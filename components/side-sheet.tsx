"use client";

import * as React from "react";
import { ArrowLeft, Pin, PinOff, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useIsPresent, useReducedMotion } from "motion/react";
import { flushSync } from "react-dom";

export interface SideSheetDetail {
  /** The heading of the second level. */
  title: string;
  /** What it holds. */
  content: React.ReactNode;
  /** Whether something in it is not saved yet. */
  dirty?: boolean;
}

export interface SideSheetProps {
  /** The heading of the sheet. */
  title: string;
  /** What the sheet holds. */
  children: React.ReactNode;
  /** The page it belongs to. Needed to pin the sheet next to it. */
  page?: React.ReactNode;
  /** The text on the button that opens it, above the page. Leave it out to open the sheet yourself. */
  label?: string;
  /** Whether something in it is not saved yet. Then it asks before it closes. */
  dirty?: boolean;
  /** Called when someone throws the changes away. */
  onDiscard?: (level: "sheet" | "detail") => void;
  /** A second level that lies over the first one. Pass null to go back. */
  detail?: SideSheetDetail | null;
  /** Called when the second level should go away. */
  onDetailClose?: () => void;
  /** The edge it comes from. */
  side?: "right" | "left";
  /** Whether it is open, when you control it. */
  open?: boolean;
  /** Whether it is open at the start. */
  defaultOpen?: boolean;
  /** Called when it opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Whether it stands next to the page instead of over it, when you control it. */
  pinned?: boolean;
  /** Whether it is pinned at the start. */
  defaultPinned?: boolean;
  /** Called when it is pinned or loosened. */
  onPinnedChange?: (pinned: boolean) => void;
  /** The width at the start, in pixels. A double press on the edge comes back to it. */
  defaultWidth?: number;
  /** The smallest and the largest width. */
  limits?: [number, number];
  /** Called with the new width. */
  onWidthChange?: (width: number) => void;
  /** Keeps it inside this component instead of the window. */
  contained?: boolean;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const EASE = "motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
const LIMITS: [number, number] = [260, 560];
const ICON = `grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`;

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

/** The width of an element, so a chart can be drawn at its real size. */
function useWidth(initial: number) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(initial);
  React.useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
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

/** The second level. It takes the focus when it arrives and gives it back when it goes. */
function Detail({ detail, left, onBack }: { detail: SideSheetDetail; left: boolean; onBack: () => void }) {
  const here = useIsPresent();
  const still = useReducedMotion();
  const ref = React.useRef<HTMLElement>(null);
  const fromRef = React.useRef<Element | null>(null);
  const titleId = React.useId();
  React.useLayoutEffect(() => {
    if (here) {
      if (document.activeElement === document.body) return;
      if (!ref.current?.contains(document.activeElement)) fromRef.current = document.activeElement;
      ref.current?.focus({ preventScroll: true });
    } else if (fromRef.current instanceof HTMLElement && (document.activeElement === document.body || document.activeElement?.closest("[inert]"))) {
      fromRef.current.focus({ preventScroll: true });
    }
  }, [here]);
  return (
    <motion.section
      ref={ref}
      tabIndex={-1}
      inert={!here}
      aria-labelledby={titleId}
      initial={{ x: left ? "-100%" : "100%" }}
      animate={{ x: 0 }}
      exit={{ x: left ? "-100%" : "100%" }}
      transition={still ? { duration: 0 } : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-10 flex flex-col bg-[var(--raised)] outline-none [background:linear-gradient(var(--raised),var(--raised))_var(--bg)]"
    >
      <header className="flex items-start gap-1.5 px-3 pb-2 pt-3">
        <button type="button" aria-label="Back" onClick={onBack} className={ICON}>
          <ArrowLeft aria-hidden="true" className="size-4" />
        </button>
        <h3 id={titleId} className="min-w-0 flex-1 pt-1 text-[15px] font-medium leading-6 [overflow-wrap:anywhere]">
          {detail.title}
        </h3>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 text-[13px] leading-5">{detail.content}</div>
    </motion.section>
  );
}

export function SideSheet({
  title,
  children,
  page,
  label,
  dirty = false,
  onDiscard,
  detail = null,
  onDetailClose,
  side = "right",
  open,
  defaultOpen = false,
  onOpenChange,
  pinned,
  defaultPinned = false,
  onPinnedChange,
  defaultWidth = 340,
  limits = LIMITS,
  onWidthChange,
  contained = false,
  className = "",
}: SideSheetProps) {
  const [isOpen, setOpen] = useValue(open, defaultOpen, onOpenChange);
  const [wantsPin, setPin] = useValue(pinned, defaultPinned, onPinnedChange);
  const [wish, setWish] = useValue<number>(undefined, defaultWidth, onWidthChange);
  const [asks, setAsks] = React.useState<"sheet" | "detail" | null>(null);
  const [pulling, setPulling] = React.useState(false);
  const [box, setBox] = React.useState<HTMLElement | null>(null);
  const [roomRef, room] = useWidth(1000);
  const pullRef = React.useRef({ x: 0, width: 0 });
  const wasRef = React.useRef<Element | null>(null);
  const titleId = React.useId();

  const left = side === "left";
  const most = Math.max(limits[0], Math.min(limits[1], room - 48));
  const width = Math.min(most, Math.max(limits[0], wish));
  /* Next to the page only while the page keeps enough room to be read. */
  const fits = page !== undefined && room - limits[0] >= 220;
  const beside = wantsPin && fits;
  const asking = asks === "detail" ? !!detail?.dirty && "detail" : asks === "sheet" && (dirty || !!detail?.dirty) && "sheet";

  const close = (level: "sheet" | "detail") => {
    if (level === "sheet") setOpen(false);
    if (level === "detail" || detail) onDetailClose?.();
  };
  const leave = (level: "sheet" | "detail") => {
    const risky = level === "detail" ? detail?.dirty : dirty || detail?.dirty;
    if (!risky) return close(level);
    wasRef.current = document.activeElement;
    flushSync(() => setAsks(level));
    box?.querySelector<HTMLElement>("[data-stay]")?.focus({ preventScroll: true });
  };
  const stay = () => {
    flushSync(() => setAsks(null));
    const was = wasRef.current;
    const inside = was instanceof HTMLElement && box?.querySelector("dialog")?.contains(was);
    (inside ? was : box?.querySelector("dialog"))?.focus({ preventScroll: true });
  };
  /* Escape and a press outside take away the top level only. */
  const back = () => {
    if (asking) stay();
    else if (detail) leave("detail");
    /* Pinned, it is a part of the page and stays. */
    else if (!beside) leave("sheet");
  };
  const { layerRef, triggerRef, layerProps } = useLayer(isOpen && !beside, back, contained ? box : undefined);

  React.useLayoutEffect(() => {
    const layer = layerRef.current;
    const trigger = triggerRef.current;
    if (!isOpen || !beside || !layer) return;
    layer.setAttribute("open", "");
    return () => {
      const inside = layer.contains(document.activeElement);
      layer.close();
      if (inside) trigger?.focus({ preventScroll: true });
    };
  }, [isOpen, beside, layerRef, triggerRef]);

  const show = () => {
    flushSync(() => setOpen(true));
    layerRef.current?.focus({ preventScroll: true });
  };
  const togglePin = () => {
    flushSync(() => setPin(!wantsPin));
    layerRef.current?.querySelector<HTMLElement>("[data-pin]")?.focus({ preventScroll: true });
  };
  const resize = (next: number) => setWish(Math.round(Math.min(most, Math.max(limits[0], next))));

  return (
    <MotionConfig reducedMotion="user">
      <style href="arc-layer" precedence="default">{STILL}</style>
      <div ref={roomRef} className={`w-full min-w-0 text-left text-fg ${className}`}>
        <div ref={setBox} className={`relative flex size-full min-w-0 ${left ? "flex-row-reverse" : ""} ${contained ? "overflow-hidden" : ""}`}>
          {(page !== undefined || label) && (
            <div className="min-w-0 flex-1 overflow-y-auto">
              {label && (
                <button ref={triggerRef} type="button" aria-expanded={isOpen} aria-haspopup={beside ? undefined : "dialog"} onClick={() => (isOpen ? leave("sheet") : show())} className={`mb-3 h-9 cursor-pointer rounded-full bg-subtle px-4 text-[13px] font-medium transition-colors hover:bg-muted ${FOCUS}`}>
                  {label}
                </button>
              )}
              {page}
            </div>
          )}
          <dialog
            ref={layerRef}
            role={beside ? "region" : "dialog"}
            aria-labelledby={titleId}
            {...layerProps}
            style={{ "--w": `${width}px` } as React.CSSProperties}
            className={
              beside
                ? `static m-0 hidden h-full max-h-none w-0 max-w-none shrink-0 overflow-hidden border-0 bg-transparent p-0 text-left text-fg outline-none duration-300 transition-discrete open:block open:w-[var(--w)] starting:open:w-0 ${pulling ? "" : "motion-safe:transition-[width,display]"} ${EASE}`
                : `${LAYER} open:block ${contained ? "absolute z-20" : "fixed"}`
            }
          >
            <div
              className={`flex h-full w-[var(--w)] max-w-full flex-col overflow-hidden outline-none [background:linear-gradient(var(--raised),var(--raised))_var(--bg)] ${
                beside
                  ? `relative ${left ? "border-r" : "border-l"} border-border`
                  : `absolute inset-y-0 shadow-[var(--shadow-overlay)] motion-safe:transition-[translate] motion-safe:duration-300 motion-safe:group-open/layer:translate-x-0 ${EASE} ${left ? "left-0 motion-safe:-translate-x-full motion-safe:starting:group-open/layer:-translate-x-full" : "right-0 motion-safe:translate-x-full motion-safe:starting:group-open/layer:translate-x-full"}`
              }`}
            >
              <div inert={!!detail || !!asking} className={`flex min-h-0 flex-1 flex-col motion-safe:transition-[translate,opacity] motion-safe:duration-300 ${EASE} ${detail ? `opacity-40 ${left ? "motion-safe:translate-x-8" : "motion-safe:-translate-x-8"}` : ""}`}>
                <header className="flex items-start gap-0.5 pb-2 pl-5 pr-3 pt-3">
                  <h2 id={titleId} className="min-w-0 flex-1 pt-1 text-[15px] font-medium leading-6 [overflow-wrap:anywhere]">
                    {title}
                  </h2>
                  {fits && (
                    <button type="button" data-pin="" aria-pressed={beside} aria-label="Pin next to the page" onClick={togglePin} className={`${ICON} ${beside ? "text-select-text" : ""}`}>
                      {beside ? <PinOff aria-hidden="true" className="size-4" /> : <Pin aria-hidden="true" className="size-4" />}
                    </button>
                  )}
                  <button type="button" aria-label="Close" onClick={() => leave("sheet")} className={ICON}>
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 text-[13px] leading-5">{children}</div>
              </div>
              <AnimatePresence initial={false}>{detail && <Detail key="detail" detail={detail} left={left} onBack={() => leave("detail")} />}</AnimatePresence>

              {/* The question comes up from the lower edge and leaves the entries in view. */}
              <div inert={!asking} className={`relative z-20 grid shrink-0 motion-safe:transition-[grid-template-rows] motion-safe:duration-300 ${EASE} ${asking ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                <div className="min-h-0 overflow-hidden">
                  <div role="group" aria-label="Changes are not saved" className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
                    <p role="status" className="min-w-0 basis-full text-[13px] leading-[18px]">
                      {asking && "Your changes are not saved yet."}
                    </p>
                    <button type="button" onClick={() => {
                      const level = asking;
                      if (!level) return;
                      setAsks(null);
                      onDiscard?.(level);
                      close(level);
                    }} className={`h-9 cursor-pointer rounded-full px-3 text-[13px] font-medium text-danger-text transition-colors hover:bg-danger-soft ${FOCUS}`}>
                      Throw away
                    </button>
                    <button type="button" data-stay="" onClick={stay} className={`h-9 cursor-pointer rounded-full bg-subtle px-4 text-[13px] font-medium transition-colors hover:bg-muted ${FOCUS}`}>
                      Keep editing
                    </button>
                  </div>
                </div>
              </div>

              <div
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="Width of the sheet"
                aria-valuemin={limits[0]}
                aria-valuemax={most}
                aria-valuenow={width}
                aria-valuetext={`${width} pixels`}
                onPointerDown={(event) => {
                  if (event.button) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pullRef.current = { x: event.clientX, width };
                  setPulling(true);
                }}
                onPointerMove={(event) => pulling && resize(pullRef.current.width + (event.clientX - pullRef.current.x) * (left ? 1 : -1))}
                onLostPointerCapture={() => setPulling(false)}
                onDoubleClick={() => resize(defaultWidth)}
                onKeyDown={(event) => {
                  const wider = left ? "ArrowRight" : "ArrowLeft";
                  const next = { ArrowLeft: 0, ArrowRight: 0, Home: limits[0], End: most }[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  resize(next || width + (event.key === wider ? 24 : -24));
                }}
                className={`group/edge absolute inset-y-0 z-30 flex w-4 cursor-ew-resize touch-none items-center outline-none ${left ? "right-0 justify-end pr-1" : "left-0 pl-1"}`}
              >
                <span className={`h-9 w-1 rounded-full transition-colors group-hover/edge:bg-[var(--fg-subtle)] group-focus-visible/edge:bg-select ${pulling ? "bg-select" : "bg-track-strong"}`} />
              </div>
            </div>
          </dialog>
        </div>
      </div>
    </MotionConfig>
  );
}

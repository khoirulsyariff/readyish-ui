"use client";

import * as React from "react";

export interface HoverCardProps {
  /** Text or a list with HoverCardTrigger in it. They all share one card. */
  children: React.ReactNode;
  /** Gets the content for a trigger. Called once for each, when it is first needed. The signal stops it when the card has closed. */
  load: (value: string, signal: AbortSignal) => React.ReactNode | Promise<React.ReactNode>;
  /** The trigger whose card is open, when you control it. Null closes it. */
  value?: string | null;
  /** The trigger whose card is open at the start. */
  defaultValue?: string | null;
  /** Called when the card opens, moves on or closes. */
  onValueChange?: (value: string | null) => void;
  /** Milliseconds to rest on a trigger until the card opens. */
  delay?: number;
  /** Width of the card in pixels. */
  width?: number;
  /** Extra classes for the outer element. */
  className?: string;
}

export interface HoverCardTriggerProps {
  /** The name that load gets. */
  value: string;
  /** Makes it a link. A finger opens the card first, and a second press follows the link. */
  href?: string;
  /** The words to press. */
  children: React.ReactNode;
  /** Extra classes for this element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const EASE = "motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]";
const Card = React.createContext<{ at: string | null; id: string }>({ at: null, id: "" });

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

type Point = [number, number];
/** Whether a point lies in a triangle. */
const within = (p: Point, a: Point, b: Point, c: Point) => {
  const side = (u: Point, v: Point) => (p[0] - v[0]) * (u[1] - v[1]) - (u[0] - v[0]) * (p[1] - v[1]);
  const signs = [side(a, b), side(b, c), side(c, a)];
  return signs.every((sign) => sign >= 0) || signs.every((sign) => sign <= 0);
};

export function HoverCardTrigger({ value, href, children, className = "" }: HoverCardTriggerProps) {
  const { at, id } = React.useContext(Card);
  const props = {
    "data-hover-card": value,
    "aria-describedby": at === value ? id : undefined,
    className: `cursor-pointer rounded-[4px] font-medium underline decoration-[1.5px] underline-offset-[3px] transition-colors ${at === value ? "text-select-text decoration-current" : "decoration-track-strong hover:decoration-current"} ${FOCUS} ${className}`,
  };
  return href ? (
    <a href={href} {...props}>
      {children}
    </a>
  ) : (
    <button type="button" aria-expanded={at === value} {...props}>
      {children}
    </button>
  );
}

export function HoverCard({ children, load, value, defaultValue = null, onValueChange, delay = 350, width = 288, className = "" }: HoverCardProps) {
  const [at, setAt] = useValue<string | null>(value, defaultValue, onValueChange);
  const [found, setFound] = React.useState<Record<string, { state: "busy" | "failed" | "ready"; content?: React.ReactNode }>>({});
  const rootRef = React.useRef<HTMLDivElement>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  /* What is about to happen: a trigger to open, or null to close. */
  const planRef = React.useRef<{ goal: string | null; timer: ReturnType<typeof setTimeout> } | null>(null);
  const lastRef = React.useRef<Point>([0, 0]);
  const touchRef = React.useRef(false);
  const closedRef = React.useRef(-1e9);
  /* A press keeps the card open until it is closed on purpose. */
  const heldRef = React.useRef(false);
  const cardId = React.useId();
  const now = at === null ? undefined : found[at];

  const triggerOf = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>("[data-hover-card]") : null);
  const triggerFor = (id: string | null) => (id === null ? null : (rootRef.current?.querySelector<HTMLElement>(`[data-hover-card="${CSS.escape(id)}"]`) ?? null));
  const cancel = () => {
    if (planRef.current) clearTimeout(planRef.current.timer);
    planRef.current = null;
  };
  const show = (goal: string | null, held = false) => {
    cancel();
    heldRef.current = held;
    if (goal === at) return;
    if (goal === null) {
      closedRef.current = performance.now();
      if (cardRef.current?.contains(document.activeElement)) triggerFor(at)?.focus({ preventScroll: true });
    }
    setAt(goal);
  };
  /** Does it soon. A plan that is running already is only put off when the pointer is on its way to the card. */
  const plan = (goal: string | null, wait: number, putOff = false) => {
    if (planRef.current?.goal === goal && !putOff) return;
    cancel();
    planRef.current = { goal, timer: setTimeout(() => act(goal), wait) };
  };
  const act = React.useEffectEvent((goal: string | null) => show(goal));
  React.useEffect(() => cancel, []);

  const fetchCard = React.useEffectEvent(async (id: string, signal: AbortSignal) => {
    const put = (entry: { state: "busy" | "failed" | "ready"; content?: React.ReactNode } | undefined) => setFound((all) => ({ ...all, [id]: entry ?? { state: "failed" } }));
    try {
      const work = load(id, signal);
      if (work instanceof Promise) put({ state: "busy" });
      const content = await work;
      if (!signal.aborted) put({ state: "ready", content });
    } catch {
      if (!signal.aborted) put({ state: "failed" });
    }
  });
  const ready = now?.state === "ready";
  const [tries, setTries] = React.useState(0);
  React.useEffect(() => {
    if (at === null || ready) return;
    const stop = new AbortController();
    fetchCard(at, stop.signal);
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- being ready does not start it again
  }, [at, tries]);

  React.useLayoutEffect(() => {
    const card = cardRef.current;
    const trigger = triggerFor(at);
    if (!card || !trigger) return;
    if (!card.matches(":popover-open")) card.showPopover();
    const place = (glide: boolean) => {
      const spot = trigger.getClientRects()[0] ?? trigger.getBoundingClientRect();
      const room = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const below = room.height - spot.bottom - 16;
      const up = card.scrollHeight > below && spot.top - 16 > below;
      card.style.transitionProperty = glide ? "" : "opacity, scale";
      card.style.left = `${Math.max(8, Math.min(spot.left + spot.width / 2 - card.offsetWidth / 2, room.width - card.offsetWidth - 8))}px`;
      card.style.top = up ? "auto" : `${spot.bottom + 8}px`;
      card.style.bottom = up ? `${room.height - spot.top + 8}px` : "auto";
      card.style.transformOrigin = up ? "bottom" : "top";
    };
    place(true);
    const settle = () => place(false);
    const observer = new ResizeObserver(() => place(true));
    observer.observe(card);
    window.addEventListener("scroll", settle, true);
    window.addEventListener("resize", settle);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", settle, true);
      window.removeEventListener("resize", settle);
    };
  }, [at]);

  /* While the card is open, the way of the pointer decides what happens next. */
  const move = React.useEffectEvent((event: PointerEvent) => {
    const card = cardRef.current;
    if (event.pointerType === "touch" || !card || heldRef.current) return;
    const point: Point = [event.clientX, event.clientY];
    const last = lastRef.current;
    lastRef.current = point;
    if (card.contains(event.target as Node)) return cancel();
    const trigger = triggerOf(event.target);
    const goal = trigger && rootRef.current?.contains(trigger) ? (trigger.dataset.hoverCard ?? null) : null;
    if (goal === at) return cancel();
    /* Open by the keyboard, it does not mind a pointer that is somewhere else. */
    if (goal === null && document.activeElement === triggerFor(at) && document.activeElement?.matches(":focus-visible")) return;
    const box = card.getBoundingClientRect();
    const edge = last[1] < box.top ? box.top : box.bottom;
    const start: Point = [last[0], last[1] + (last[1] < box.top ? -4 : 4)];
    const heading = point[1] !== last[1] && within(point, start, [box.left - 8, edge], [box.right + 8, edge]);
    plan(goal, heading ? 300 : goal === null ? 160 : 90, heading);
  });
  const press = React.useEffectEvent((event: PointerEvent) => {
    if (!cardRef.current?.contains(event.target as Node) && triggerOf(event.target)?.dataset.hoverCard !== at) show(null);
  });
  const key = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    show(null);
  });
  const open = at !== null;
  React.useEffect(() => {
    if (!open) return;
    const handlers = { pointermove: (event: PointerEvent) => move(event), pointerdown: (event: PointerEvent) => press(event) };
    const handleKey = (event: KeyboardEvent) => key(event);
    window.addEventListener("pointermove", handlers.pointermove);
    window.addEventListener("pointerdown", handlers.pointerdown, true);
    window.addEventListener("keydown", handleKey, true);
    return () => {
      window.removeEventListener("pointermove", handlers.pointermove);
      window.removeEventListener("pointerdown", handlers.pointerdown, true);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [open]);

  return (
    <Card.Provider value={{ at, id: cardId }}>
      <div
        ref={rootRef}
        onPointerOver={(event) => {
          const goal = triggerOf(event.target)?.dataset.hoverCard;
          if (event.pointerType === "touch" || open || goal === undefined) return;
          lastRef.current = [event.clientX, event.clientY];
          /* Right after a card was closed the next one comes at once. */
          plan(goal, performance.now() - closedRef.current < 400 ? 60 : delay);
        }}
        onPointerOut={(event) => !open && triggerOf(event.target) && cancel()}
        onPointerDownCapture={(event) => {
          touchRef.current = event.pointerType === "touch";
        }}
        onFocus={(event) => {
          const goal = triggerOf(event.target)?.dataset.hoverCard;
          if (goal !== undefined && goal !== at && event.target.matches(":focus-visible")) plan(goal, open ? 0 : delay);
        }}
        onBlur={(event) => {
          if (!triggerOf(event.target) || cardRef.current?.contains(event.relatedTarget) || heldRef.current) return;
          if (!triggerOf(event.relatedTarget)) show(null);
        }}
        onClick={(event) => {
          const trigger = triggerOf(event.target);
          const goal = trigger?.dataset.hoverCard;
          if (goal === undefined) return;
          if (trigger instanceof HTMLAnchorElement) {
            if (!touchRef.current || goal === at) return;
            event.preventDefault();
          }
          show(heldRef.current && goal === at ? null : goal, true);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || !open || triggerOf(event.target)?.dataset.hoverCard !== at) return;
          event.preventDefault();
          cardRef.current?.focus({ preventScroll: true });
        }}
        className={`min-w-0 text-left text-fg ${className}`}
      >
        {children}
      </div>
      {open && (
        <div
          ref={cardRef}
          id={cardId}
          popover="manual"
          role="group"
          aria-label="Preview"
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key !== "Tab") return;
            const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href],button,input,[tabindex='0']")];
            const here = document.activeElement;
            const edge = event.shiftKey ? here === stops[0] || here === event.currentTarget : here === stops.at(-1) || !stops.length;
            if (!edge) return;
            /* From the trigger the Tab key then goes on through the page as usual. */
            if (event.shiftKey) event.preventDefault();
            triggerFor(at)?.focus({ preventScroll: true });
            if (!event.shiftKey) show(null);
          }}
          style={{ width }}
          className={`fixed inset-auto m-0 max-w-[calc(100vw-16px)] overflow-hidden rounded-[18px] border-0 p-0 text-left text-[13px] leading-5 text-fg shadow-[var(--shadow-overlay)] outline-none focus-visible:ring-2 focus-visible:ring-select [background:linear-gradient(var(--raised),var(--raised))_var(--bg)] motion-safe:transition-[left,opacity,scale] motion-safe:duration-300 motion-safe:starting:scale-[0.97] motion-safe:starting:opacity-0 ${EASE}`}
        >
          <Fit>
            <div key={`${at}-${now?.state}`} aria-live="polite" className="p-4 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
              {ready ? (
                now?.content
              ) : now?.state === "failed" ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-fg-muted">This could not be loaded.</p>
                  <button type="button" onClick={() => {
                    cardRef.current?.focus({ preventScroll: true });
                    setTries(tries + 1);
                  }} className={`h-8 cursor-pointer rounded-full bg-subtle px-3 font-medium transition-colors hover:bg-muted ${FOCUS}`}>
                    Try again
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 py-1">
                  <span className="sr-only">Loading</span>
                  {["w-2/5", "w-full", "w-4/5"].map((size) => (
                    <span key={size} aria-hidden="true" className={`block h-2.5 rounded-full bg-track motion-safe:animate-pulse ${size}`} />
                  ))}
                </div>
              )}
            </div>
          </Fit>
        </div>
      )}
    </Card.Provider>
  );
}

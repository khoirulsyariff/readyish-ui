"use client";

import * as React from "react";
import { ArrowUpRight } from "lucide-react";

export interface CitationSource {
  id: string;
  title: string;
  /** Only http and https addresses become links. */
  url: string;
  /** The passage the answer relies on. */
  quote?: string;
  /** The name of the site. Defaults to the host in the url. */
  site?: string;
  /** An icon in place of the first letter of the site. */
  icon?: React.ReactNode;
}

export interface CitationProps {
  /** The sources behind this part of the answer. */
  sources: CitationSource[];
  /** The number of the first source in your list. More sources count up from here. */
  number?: number;
  /** The words the sources support. They light up while the card is open. */
  children?: React.ReactNode;
  /** Text for the chip in place of the numbers. */
  label?: string;
  /** Called when someone opens a source. */
  onSourceOpen?: (source: CitationSource) => void;
  /** Extra classes for the chip. */
  className?: string;
}

const OPEN_DELAY = 120;
const CLOSE_DELAY = 200;

const GAP = 6;
const MARGIN = 8;

/** Opens the panel in the top layer, next to its anchor and clear of scroll containers. */
function useAnchoredPanel<Panel extends HTMLElement>(open: boolean, onClose: () => void, align: "start" | "end") {
  const anchorRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<Panel>(null);
  const closeRef = React.useRef(onClose);
  React.useLayoutEffect(() => {
    closeRef.current = onClose;
  });

  React.useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!open || !anchor || !panel) return;

    const place = () => {
      const box = anchor.getBoundingClientRect();
      const room = { width: document.documentElement.clientWidth, height: window.innerHeight };
      panel.style.maxHeight = "";
      const natural = panel.offsetHeight;
      const below = room.height - box.bottom - GAP - MARGIN;
      const above = box.top - GAP - MARGIN;
      const up = natural > below && above > below;
      const height = Math.min(natural, Math.max(up ? above : below, 96));
      const left = align === "start" ? box.left : box.right - panel.offsetWidth;
      panel.style.maxHeight = `${height}px`;
      panel.style.left = `${Math.max(MARGIN, Math.min(left, room.width - panel.offsetWidth - MARGIN))}px`;
      panel.style.top = `${up ? box.top - GAP - height : box.bottom + GAP}px`;
      panel.style.transformOrigin = `${align === "start" ? "left" : "right"} ${up ? "bottom" : "top"}`;
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.contains(target) && !anchor.contains(target)) closeRef.current();
    };
    const handleScroll = (event: Event) => {
      if (!panel.contains(event.target as Node)) place();
    };

    panel.showPopover();
    place();
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open, align]);

  return { anchorRef, panelRef };
}

/** Opaque even when a theme makes --raised translucent, so the page does not show through. */
const PANEL =
  "fixed inset-auto m-0 border-0 p-0 text-left text-fg shadow-[var(--shadow-overlay)] [background:linear-gradient(var(--raised),var(--raised))_var(--bg)] motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-[0.97] motion-safe:starting:opacity-0";

/** Answers can contain any address, so only web links are made clickable. */
function parseUrl(url: string) {
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) ? parsed : null;
  } catch {
    return null;
  }
}

function SourceEntry({ source, index, number, onOpen }: { source: CitationSource; index: number; number?: number; onOpen?: () => void }) {
  const url = parseUrl(source.url);
  const site = source.site ?? url?.hostname.replace(/^www\./, "") ?? "Unknown site";
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[12px] leading-4 text-fg-muted">
        <span
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center overflow-hidden rounded-[5px] bg-muted text-[9px] font-semibold uppercase [&_img]:size-full [&_svg]:size-3"
        >
          {source.icon ?? site[0]}
        </span>
        <span className="min-w-0 flex-1 truncate">{site}</span>
        {number !== undefined && <span className="tabular-nums text-fg-subtle">{number}</span>}
      </span>
      <span className="mt-1 flex items-start gap-1 text-[13px] font-medium leading-[18px] text-fg">
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{source.title}</span>
        {url && (
          <ArrowUpRight
            aria-hidden="true"
            className="mt-0.5 size-3.5 shrink-0 text-fg-subtle motion-safe:transition-transform group-hover/source:-translate-y-0.5 group-hover/source:translate-x-0.5"
          />
        )}
      </span>
      {source.quote && (
        <span className="mt-1.5 line-clamp-4 text-[12.5px] leading-[19px] text-fg-muted">
          {/* A marker runs over the passage when the card opens. */}
          <span
            style={{ transitionDelay: `${150 + index * 120}ms` }}
            className="bg-[linear-gradient(var(--select-soft),var(--select-soft))] bg-[length:100%_100%] bg-no-repeat [box-decoration-break:clone] motion-safe:transition-[background-size] motion-safe:duration-700 motion-safe:ease-out motion-safe:starting:bg-[length:0%_100%] motion-reduce:transition-none"
          >
            {source.quote}
          </span>
        </span>
      )}
    </>
  );
  const box = "block rounded-[12px] px-2.5 py-2";
  return url ? (
    <a
      href={url.href}
      target="_blank"
      rel="noreferrer"
      onClick={onOpen}
      className={`group/source ${box} no-underline outline-none transition-colors hover:bg-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-select`}
    >
      {body}
    </a>
  ) : (
    <span className={box}>{body}</span>
  );
}

export function Citation({ sources, number = 1, children, label, onSourceOpen, className = "" }: CitationProps) {
  const [open, setOpen] = React.useState(false);
  /* A click keeps the card open after the pointer leaves. */
  const [pinned, setPinned] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const cardId = React.useId();

  const close = () => {
    clearTimeout(timer.current);
    setOpen(false);
    setPinned(false);
  };
  const { anchorRef, panelRef } = useAnchoredPanel<HTMLSpanElement>(open, close, "start");
  React.useEffect(() => () => clearTimeout(timer.current), []);

  const hover = (event: React.PointerEvent, next: boolean) => {
    if (event.pointerType === "touch") return;
    clearTimeout(timer.current);
    if (next === open || (pinned && !next)) return;
    timer.current = setTimeout(() => setOpen(next), next ? OPEN_DELAY : CLOSE_DELAY);
  };

  if (!sources.length) return null;
  const last = number + sources.length - 1;
  const range = last > number ? `${number}–${last}` : `${number}`;

  return (
    /* Only spans inside, so a citation can sit in the middle of a paragraph. */
    <span
      className={children ? "" : "inline-block"}
      onPointerEnter={(event) => hover(event, true)}
      onPointerLeave={(event) => hover(event, false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        close();
        anchorRef.current?.focus();
      }}
      onBlur={(event) => {
        if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {children && (
        <span
          className={`rounded-[3px] bg-[linear-gradient(var(--select-soft),var(--select-soft))] bg-no-repeat [box-decoration-break:clone] motion-safe:transition-[background-size] motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? "bg-[length:100%_100%]" : "bg-[length:0%_100%]"}`}
        >
          {children}
        </span>
      )}
      <button
        ref={anchorRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? cardId : undefined}
        aria-label={`${sources.length === 1 ? "Source" : "Sources"} ${range}${label ? `, ${label}` : ""}`}
        onClick={() => {
          if (open && pinned) return close();
          clearTimeout(timer.current);
          setPinned(true);
          setOpen(true);
        }}
        className={[
          "relative mx-0.5 inline-flex h-[18px] min-w-[18px] -translate-y-px cursor-pointer items-center justify-center rounded-full px-1.5 align-middle text-[11px] font-medium leading-none tabular-nums outline-none transition-[background-color,color,scale] after:absolute after:-inset-1 focus-visible:ring-2 focus-visible:ring-select",
          open ? "bg-select text-white motion-safe:scale-110" : "bg-muted text-fg-muted hover:bg-select-soft hover:text-select-text",
          className,
        ].join(" ")}
      >
        {label ?? range}
      </button>
      {open && (
        <span
          ref={panelRef}
          id={cardId}
          popover="manual"
          role="group"
          aria-label={sources.length === 1 ? "Source" : `${sources.length} sources`}
          className={`${PANEL} w-[300px] max-w-[calc(100vw-16px)] overflow-y-auto whitespace-normal rounded-[18px] p-1.5 font-normal`}
        >
          {sources.map((source, index) => (
            <SourceEntry
              key={source.id}
              source={source}
              index={index}
              number={sources.length > 1 ? number + index : undefined}
              onOpen={() => onSourceOpen?.(source)}
            />
          ))}
        </span>
      )}
    </span>
  );
}

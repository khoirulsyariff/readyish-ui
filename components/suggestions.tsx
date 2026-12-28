"use client";

import * as React from "react";
import { CornerDownRight } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

export interface Suggestion {
  id: string;
  label: string;
  /** The full prompt to send, when it is longer than the label. */
  prompt?: string;
  icon?: React.ReactNode;
}

export interface SuggestionsProps {
  /** The suggestions, in order. */
  items: Suggestion[];
  /** Called with the text to send and the suggestion. */
  onSelect: (prompt: string, item: Suggestion) => void;
  /** Pills that wrap, one row that scrolls sideways, or a list for longer questions. */
  layout?: "wrap" | "row" | "list";
  /** A small heading above them. */
  label?: string;
  /** Shows placeholders while the suggestions are on their way. */
  loading?: boolean;
  /** Turns them off. */
  disabled?: boolean;
  /** Extra classes for the outer element. */
  className?: string;
}

const WIDTHS = [148, 196, 124];
const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;
const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-select";

export function Suggestions({
  items,
  onSelect,
  layout = "wrap",
  label,
  loading = false,
  disabled = false,
  className = "",
}: SuggestionsProps) {
  const labelId = React.useId();
  const listRef = React.useRef<HTMLUListElement>(null);
  const [hoverId, setHoverId] = React.useState<string | null>(null);
  /* The one that was pressed leaves in its own way when the next set arrives. */
  const [pickedId, setPickedId] = React.useState<string | null>(null);

  /* The pressed one is gone once new ones arrive, so focus moves on to the first of those. */
  React.useLayoutEffect(() => {
    if (pickedId === null || items.some((item) => item.id === pickedId)) return;
    const focused = document.activeElement;
    if (focused && focused !== document.body && listRef.current?.contains(focused)) {
      listRef.current.querySelector<HTMLElement>(`[data-id="${CSS.escape(items[0]?.id ?? "")}"] button`)?.focus();
    }
  }, [items, pickedId]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const buttons = [...(listRef.current?.querySelectorAll<HTMLElement>("button:enabled") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (at === -1 || next === undefined) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length]?.focus();
  };
  const list = layout === "list";
  const container = list
    ? "flex flex-col"
    : layout === "row"
      ? /* The padding leaves room for shadows and focus rings, which scrolling would cut off. */
        "-m-1 flex snap-x gap-2 overflow-x-auto p-1 [scrollbar-width:none]"
      : "flex flex-wrap gap-2";

  if (!loading && !items.length) return null;

  return (
    <div className={`w-full min-w-0 text-left text-fg ${className}`} aria-busy={loading || undefined}>
      {label && (
        <p id={labelId} className="mb-2 text-[13px] font-medium text-fg-muted">
          {label}
        </p>
      )}
      {loading ? (
        <div className={container}>
          <span role="status" className="sr-only">
            Loading suggestions
          </span>
          {WIDTHS.map((width) => (
            <span key={width} aria-hidden="true" className={list ? "flex h-11 items-center" : "contents"}>
              <span
                style={{ width: list ? width * 1.5 : width }}
                className={`block max-w-full shrink-0 bg-muted motion-safe:animate-pulse ${list ? "h-3.5 rounded-[6px]" : "h-9 rounded-full"}`}
              />
            </span>
          ))}
        </div>
      ) : (
        <MotionConfig reducedMotion="user">
          <ul
            ref={listRef}
            onKeyDown={handleKeyDown}
            onPointerLeave={() => setHoverId(null)}
            aria-labelledby={label ? labelId : undefined} aria-label={label ? undefined : "Suggestions"} className={`relative isolate ${container}`}
          >
            <AnimatePresence mode="popLayout" custom={pickedId}>
            {items.map((item, index) => (
              <motion.li
                key={item.id}
                data-id={item.id}
                variants={{
                  hidden: { opacity: 0, y: 10, scale: 0.94, filter: "blur(4px)" },
                  shown: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: { ...SPRING, delay: 0.08 + Math.min(index, 8) * 0.045 } },
                  /* The pressed one flies up, the others make way. */
                  gone: (picked: string | null) =>
                    picked === item.id
                      ? { opacity: 0, y: -26, transition: { duration: 0.32, ease: [0.4, 0, 0.6, 1] } }
                      : { opacity: 0, scale: 0.92, filter: "blur(4px)", transition: { duration: 0.16 } },
                }}
                initial="hidden"
                animate="shown"
                exit="gone"
                onPointerEnter={() => setHoverId(item.id)}
                className={list ? "relative" : `max-w-full ${layout === "row" ? "shrink-0 snap-start" : ""}`}
              >
                {list && hoverId === item.id && !disabled && (
                  <motion.span layoutId={`${labelId}-hover`} aria-hidden="true" transition={SPRING} style={{ borderRadius: 12 }} className="absolute inset-0 -z-10 bg-subtle" />
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setPickedId(item.id);
                    onSelect(item.prompt ?? item.label, item);
                  }}
                  className={[
                    "group/item flex cursor-pointer items-center gap-2 text-left text-[14px] leading-5 disabled:cursor-default disabled:opacity-50 motion-safe:transition-[background-color,box-shadow,scale] [&_svg]:size-4 [&_svg]:shrink-0",
                    FOCUS_RING,
                    list
                      ? "min-h-11 w-full rounded-[12px] px-2.5 py-2.5"
                      : "min-h-9 max-w-full rounded-[18px] bg-surface px-3.5 py-2 shadow-[var(--shadow-btn-secondary)] enabled:hover:bg-subtle enabled:active:scale-[0.97] dark:shadow-[0_0_0_1px_var(--border)]",
                  ].join(" ")}
                >
                  {(item.icon || list) && (
                    <span className="text-fg-subtle motion-safe:transition-transform group-enabled/item:group-hover/item:translate-x-0.5">
                      {item.icon ?? <CornerDownRight aria-hidden="true" />}
                    </span>
                  )}
                  <span className={`min-w-0 [overflow-wrap:anywhere] ${layout === "row" ? "whitespace-nowrap" : ""}`}>{item.label}</span>
                </button>
              </motion.li>
            ))}
            </AnimatePresence>
          </ul>
        </MotionConfig>
      )}
    </div>
  );
}

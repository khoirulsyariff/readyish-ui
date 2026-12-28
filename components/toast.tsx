"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, Pause, TriangleAlert, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

export type ToastTone = "neutral" | "success" | "warning" | "danger";

export interface ToastAction {
  /** The word on the button. */
  label: string;
  /** Called when it is pressed. The message leaves afterwards. */
  onClick: () => void;
}

export interface ToastProps {
  /** What happened, in a few words. */
  title: string;
  /** A second line with more about it. */
  description?: string;
  /** The mood. It picks an icon and its color. */
  tone?: ToastTone;
  /** Whether it is on screen, when you control it. */
  open?: boolean;
  /** Whether it starts on screen. */
  defaultOpen?: boolean;
  /** Called when it closes, by itself or by hand. */
  onOpenChange?: (open: boolean) => void;
  /** How long it stays, in milliseconds. The time stands still while someone points at it, is inside it or looks at another tab. Use Infinity to keep it until it is closed. */
  duration?: number;
  /** One more button, such as "Open". */
  action?: ToastAction;
  /** Shows an undo button and is called once when it is pressed. Return a promise if it takes a while. If it fails, people can try again. */
  onUndo?: () => void | Promise<unknown>;
  /** Called exactly once when it is too late to undo: the time is over, it was closed, it was removed, or the page was left. Never after an undo. Do the real work here. */
  onCommit?: () => void;
  /** The word on the undo button. */
  undoLabel?: string;
  /** What it says after an undo. */
  undoneText?: string;
  /** What it says when the undo failed. */
  failedText?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const TICK = 200;
const AFTER_UNDO = 2600;
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const BUTTON = `h-8 shrink-0 cursor-pointer rounded-full px-3 text-[13px] font-medium transition-[background-color,color,scale] motion-safe:active:scale-[0.97] ${FOCUS}`;
const TONES = {
  neutral: { icon: null, text: "text-fg", line: "bg-fg-muted" },
  success: { icon: CircleCheck, text: "text-success-text", line: "bg-success" },
  warning: { icon: TriangleAlert, text: "text-warning-text", line: "bg-warning" },
  danger: { icon: CircleAlert, text: "text-danger-text", line: "bg-danger" },
};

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

type MessageProps = Required<Pick<ToastProps, "title" | "tone" | "duration" | "undoLabel" | "undoneText" | "failedText">> &
  Pick<ToastProps, "description" | "action" | "onUndo" | "onCommit"> & { onClose: () => void; onSay: (text: string) => void };

/* One showing of the message. It starts fresh every time it opens. */
function Message({ title, description, tone, duration, action, onUndo, onCommit, undoLabel, undoneText, failedText, onClose, onSay }: MessageProps) {
  const [phase, setPhase] = React.useState<"ready" | "busy" | "failed" | "undone">("ready");
  const [left, setLeft] = React.useState(duration);
  const [holds, setHolds] = React.useState({ pointer: false, focus: false, away: false });
  const [thrown, setThrown] = React.useState(0);
  const time = React.useRef(duration);
  const settled = React.useRef(false);
  const closed = React.useRef(false);
  const later = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const cameFrom = React.useRef<HTMLElement>(null);
  const held = holds.pointer || holds.focus || holds.away;
  const runs = !held && phase !== "busy" && (phase === "undone" || Number.isFinite(duration));

  const settle = () => {
    if (settled.current) return;
    settled.current = true;
    onCommit?.();
  };
  const close = () => {
    if (closed.current) return;
    closed.current = true;
    if (rootRef.current?.contains(document.activeElement)) cameFrom.current?.focus();
    settle();
    onClose();
  };
  const timeUp = React.useEffectEvent(close);
  const leave = React.useEffectEvent(settle);
  const say = React.useEffectEvent(() => onSay([title, description].filter(Boolean).join(". ")));

  React.useEffect(() => {
    if (!runs) return;
    const clock = { last: performance.now() };
    const timer = setInterval(() => {
      const now = performance.now();
      time.current -= now - clock.last;
      clock.last = now;
      if (time.current > 0) return setLeft(time.current);
      clearInterval(timer);
      timeUp();
    }, TICK);
    return () => clearInterval(timer);
  }, [runs]);

  React.useEffect(() => {
    clearTimeout(later.current);
    /* The live region has to be there first, or nothing is read. */
    const speak = setTimeout(() => say(), 100);
    const look = () => setHolds((now) => ({ ...now, away: document.hidden }));
    const hide = () => timeUp();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pagehide", hide);
    return () => {
      clearTimeout(speak);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pagehide", hide);
      /* Waits one turn, because React may mount it again right away. */
      later.current = setTimeout(() => leave(), 0);
    };
  }, []);

  const restart = (next: number) => {
    time.current = next;
    setLeft(next);
  };
  const undo = async () => {
    if (settled.current || phase === "busy") return;
    /* From here on it must not go through, also when the page is left while it waits. */
    settled.current = true;
    try {
      const work = onUndo?.();
      if (work instanceof Promise) setPhase("busy");
      await work;
      /* The button goes away, so focus moves to its neighbor. */
      if (rootRef.current?.querySelector("[data-undo]") === document.activeElement) rootRef.current?.querySelector<HTMLElement>("[data-close]")?.focus();
      setPhase("undone");
      restart(AFTER_UNDO);
      onSay(undoneText);
    } catch {
      settled.current = false;
      setPhase("failed");
      restart(duration);
      onSay(failedText);
    }
  };

  const mood = TONES[phase === "undone" ? "neutral" : phase === "failed" ? "danger" : tone];
  const text = phase === "undone" ? undoneText : phase === "failed" ? failedText : title;
  const share = phase === "undone" ? 1 : Math.max(0, Math.min(1, left / (duration || 1)));

  return (
    <motion.div
      ref={rootRef}
      role="group"
      aria-label={title}
      drag="x"
      dragSnapToOrigin
      dragElastic={0.7}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) < 90 && Math.abs(info.velocity.x) < 500) return;
        setThrown(Math.sign(info.offset.x));
        close();
      }}
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={thrown ? { opacity: 0, x: thrown * 320, transition: { duration: 0.22 } } : { opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.18 } }}
      onPointerEnter={() => setHolds((now) => ({ ...now, pointer: true }))}
      onPointerLeave={() => setHolds((now) => ({ ...now, pointer: false }))}
      onPointerUp={(event) => event.pointerType !== "mouse" && phase === "ready" && restart(duration)}
      onFocus={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) cameFrom.current = event.relatedTarget as HTMLElement | null;
        setHolds((now) => ({ ...now, focus: true }));
      }}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setHolds((now) => ({ ...now, focus: false }))}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        close();
      }}
      className="relative overflow-hidden rounded-[20px] bg-[var(--raised)] p-3 pb-[18px] text-left text-fg shadow-[var(--shadow-overlay)]"
    >
      <div className="flex items-start gap-1">
        <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-1">
          <div key={phase === "busy" ? "ready" : phase} className="flex min-w-0 flex-1 basis-[130px] gap-2.5 self-center pl-1 motion-safe:transition-[opacity,translate] motion-safe:duration-300 motion-safe:starting:translate-y-1.5 motion-safe:starting:opacity-0">
            {mood.icon && <mood.icon aria-hidden="true" className={`mt-px size-[18px] shrink-0 ${mood.text}`} />}
            <div className="min-w-0">
              <p className="text-[14px] font-medium leading-5 [overflow-wrap:anywhere]">{text}</p>
              {description && phase !== "undone" && <p className="text-[13px] leading-[18px] text-fg-muted [overflow-wrap:anywhere]">{description}</p>}
            </div>
          </div>
          <div className="ml-auto flex items-center">
            {action && phase !== "undone" && (
              <button
                type="button"
                onClick={() => {
                  action.onClick();
                  close();
                }}
                className={`${BUTTON} text-fg-muted hover:bg-muted hover:text-fg`}
              >
                {action.label}
              </button>
            )}
            {onUndo && phase !== "undone" && (
              <button type="button" data-undo="" aria-disabled={phase === "busy"} onClick={undo} className={`${BUTTON} text-select-text hover:bg-select-soft aria-disabled:opacity-60`}>
                {phase === "busy" ? "Undoing" : phase === "failed" ? "Try again" : undoLabel}
              </button>
            )}
          </div>
        </div>
        <button type="button" data-close="" aria-label="Close" onClick={close} className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-fg-muted transition-colors hover:bg-muted hover:text-fg ${FOCUS}`}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      {/* The time that is left. It stands still while somebody reads, and runs back after an undo. */}
      {Number.isFinite(duration) && (
        <div aria-hidden="true" className={`absolute inset-x-4 bottom-2 h-[3px] rounded-full bg-track transition-opacity duration-500 ${phase === "undone" ? "opacity-0 delay-300" : ""}`}>
          <span style={{ width: `${share * 100}%` }} className={`relative block h-full rounded-full motion-safe:transition-[width,background-color] ${phase === "undone" ? "motion-safe:duration-500" : "motion-safe:duration-200 motion-safe:ease-linear"} ${mood.line}`}>
            <span className={`absolute right-0 top-1/2 grid size-3.5 -translate-y-1/2 translate-x-1/2 place-items-center rounded-full bg-[var(--raised)] text-fg transition-opacity duration-150 ${held && phase !== "undone" ? "" : "opacity-0"}`}>
              <Pause className="size-2.5 fill-current" />
            </span>
          </span>
        </div>
      )}
    </motion.div>
  );
}

export function Toast({
  title,
  description,
  tone = "neutral",
  open,
  defaultOpen = true,
  onOpenChange,
  duration = 6000,
  action,
  onUndo,
  onCommit,
  undoLabel = "Undo",
  undoneText = "Undone",
  failedText = "That could not be undone",
  className = "",
}: ToastProps) {
  const [shown, setShown] = useValue(open, defaultOpen, onOpenChange);
  const [said, setSaid] = React.useState("");
  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 36 }}>
      <div className={`w-full min-w-0 max-w-[400px] ${className}`}>
        <p role="status" className="sr-only">
          {said}
        </p>
        <AnimatePresence>
          {shown && (
            <Message
              key="message"
              {...{ title, description, tone, duration, action, onUndo, onCommit, undoLabel, undoneText, failedText }}
              onSay={setSaid}
              onClose={() => {
                setSaid("");
                setShown(false);
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

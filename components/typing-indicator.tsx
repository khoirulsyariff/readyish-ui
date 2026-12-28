"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { MotionConfig, motion, useReducedMotion } from "motion/react";

export interface TypingPerson {
  /** A unique name for this person or assistant. */
  id: string;
  name: string;
  /** A picture in place of the first letter. */
  avatar?: React.ReactNode;
  /** What they do right now. It decides how the sign moves. */
  doing: "writing" | "thinking" | "reading" | "recording";
  /** More exact words, such as "reading the tide table". Without them, the plain word shows. */
  detail?: string;
  /** What they wrote. As soon as it is there, the sign turns into the message. */
  message?: string;
}

export interface TypingIndicatorProps {
  /** Everyone who is busy, in the order they began. Keep people in the list after their message arrived, or move it to your own list. */
  people: TypingPerson[];
  /** Whether the list of who does what is open, when you control it. */
  open?: boolean;
  /** Whether it starts open. */
  defaultOpen?: boolean;
  /** Called when someone opens or closes the list. It only exists with two or more busy people. */
  onOpenChange?: (open: boolean) => void;
  /** Extra classes for the outer element. */
  className?: string;
}

const PIECES = {
  writing: ["h-1.5 w-1.5", "h-1.5 w-1.5", "h-1.5 w-1.5"],
  thinking: ["h-2 w-2", "h-1.5 w-1.5", "h-1 w-1"],
  reading: ["h-0.5 w-4", "h-0.5 w-4", "h-0.5 w-2.5"],
  recording: ["h-3 w-[3px]", "h-4 w-[3px]", "h-2.5 w-[3px]"],
};
const MOVE = {
  writing: "motion-safe:animate-[typing-indicator-hop_1.1s_ease-in-out_infinite]",
  thinking: "motion-safe:animate-[typing-indicator-breathe_1.6s_ease-in-out_infinite]",
  reading: "origin-left motion-safe:animate-[typing-indicator-read_2.1s_ease-in-out_infinite]",
  recording: "motion-safe:animate-[typing-indicator-wave_0.9s_ease-in-out_infinite]",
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

/** Three small pieces. Their form and their way to move say what is going on. */
function Sign({ doing }: { doing: TypingPerson["doing"] }) {
  return (
    <span aria-hidden="true" className={`flex h-5 w-6 shrink-0 justify-center gap-1 ${doing === "reading" ? "flex-col items-start pl-1" : "items-center"}`}>
      {PIECES[doing].map((size, index) => (
        <span key={`${doing}-${index}`} style={{ animationDelay: `${index * 160}ms` }} className={`rounded-full bg-fg-muted motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:scale-0 ${size} ${MOVE[doing]}`} />
      ))}
    </span>
  );
}

function Face({ person }: { person: TypingPerson }) {
  return (
    <span aria-hidden="true" className="grid size-7 place-items-center overflow-hidden rounded-full bg-muted text-[12px] font-medium text-fg-muted ring-2 ring-[var(--bg)] [&_img]:size-full [&_img]:object-cover">
      {person.avatar ?? (person.name.trim().charAt(0).toUpperCase() || "?")}
    </span>
  );
}

export function TypingIndicator({ people, open, defaultOpen = false, onOpenChange, className = "" }: TypingIndicatorProps) {
  const [wide, setWide] = useValue(open, defaultOpen, onOpenChange);
  const still = useReducedMotion();
  const baseId = React.useId();
  const listRef = React.useRef<HTMLUListElement>(null);
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const focused = React.useRef(false);

  /* When a message arrives, the button makes way for a new one. Focus goes along. */
  React.useLayoutEffect(() => {
    if (!focused.current || document.activeElement !== document.body) return;
    (toggleRef.current ?? listRef.current)?.focus({ preventScroll: true });
    focused.current = !!toggleRef.current;
  }, [people]);

  const busy = people.filter((person) => person.message === undefined);
  const arrived = people.filter((person) => person.message !== undefined);
  const [first, second] = busy;
  const several = busy.length > 1;
  const shown = several && wide;
  const does = (person: TypingPerson) => person.detail ?? person.doing;
  const same = busy.every((person) => does(person) === does(first));
  const names = !first ? "" : busy.length === 1 ? first.name : busy.length === 2 ? `${first.name} and ${second.name}` : `${first.name}, ${second.name} and ${busy.length - 2} more`;
  const line = !first ? "" : several ? `${names} are ${same ? does(first) : "busy"}` : `${first.name} is ${does(first)}`;
  const spring = still ? { duration: 0 } : ({ type: "spring", stiffness: 380, damping: 34 } as const);

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <div className={`w-full min-w-0 text-left text-fg ${className}`}>
        <style href="typing-indicator-moves" precedence="default">
          {`@keyframes typing-indicator-hop{0%,60%,100%{transform:none}30%{transform:translateY(-4px)}}@keyframes typing-indicator-breathe{0%,100%{opacity:.3}50%{opacity:1}}@keyframes typing-indicator-read{0%,15%{transform:scaleX(.15)}55%,100%{transform:none}}@keyframes typing-indicator-wave{0%,100%{transform:scaleY(.4)}50%{transform:none}}`}
        </style>
        <ul ref={listRef} tabIndex={-1} aria-label="Messages" className="flex flex-col gap-2.5 outline-none">
            {arrived.map((person) => (
              <motion.li key={`message-${person.id}`} layout="position" className="flex items-end gap-2">
                <motion.span layoutId={`${baseId}-face-${person.id}`} className="shrink-0">
                  <Face person={person} />
                </motion.span>
                <div className="min-w-0">
                  <p className="mb-0.5 px-3 text-[12px] leading-4 text-fg-muted [overflow-wrap:anywhere]">{person.name}</p>
                  {/* It takes over the place and the size of the sign, and grows from there. */}
                  <motion.div layoutId={`${baseId}-bubble-${person.id}`} style={{ borderRadius: 18 }} className="w-fit max-w-full overflow-hidden bg-subtle">
                    <motion.p layout="position" className="whitespace-pre-line px-3.5 py-2 text-[14px] leading-[22px] [overflow-wrap:anywhere] motion-safe:transition-opacity motion-safe:duration-500 motion-safe:starting:opacity-0">
                      {person.message || "\u200b"}
                    </motion.p>
                  </motion.div>
                </div>
              </motion.li>
            ))}
            {first && (
              /* Belongs to whoever began first, so that person's message can grow out of it. */
              <motion.li key={`busy-${first.id}`} layout="position" className="flex items-end gap-2">
                <span className="flex shrink-0">
                  {busy.slice(0, 3).map((person, index) => (
                    <motion.span key={person.id} layoutId={`${baseId}-face-${person.id}`} style={{ marginLeft: index ? -10 : 0, zIndex: 3 - index }} className="relative">
                      <Face person={person} />
                    </motion.span>
                  ))}
                </span>
                <motion.div layoutId={`${baseId}-bubble-${first.id}`} style={{ borderRadius: 18 }} className="min-w-0 max-w-full overflow-hidden bg-subtle">
                  <motion.div layout="position" className="motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                    {several ? (
                      <button
                        type="button"
                        ref={toggleRef}
                        aria-expanded={shown}
                        onFocus={() => {
                          focused.current = true;
                        }}
                        onBlur={(event) => {
                          if (event.currentTarget.isConnected) focused.current = false;
                        }}
                        onClick={() => setWide(!wide)}
                        className="flex min-h-[38px] w-full cursor-pointer items-center gap-2 rounded-[18px] py-2 pl-2.5 pr-3 text-left text-[13px] leading-[18px] text-fg-muted outline-none transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-select"
                      >
                        <Sign doing={same ? first.doing : "writing"} />
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{line}</span>
                        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 motion-safe:transition-[rotate] motion-safe:duration-200 ${shown ? "rotate-180" : ""}`} />
                      </button>
                    ) : (
                      <p className="flex min-h-[38px] items-center gap-2 py-2 pl-2.5 pr-3.5 text-[13px] leading-[18px] text-fg-muted">
                        <Sign doing={first.doing} />
                        <span key={line} className="min-w-0 [overflow-wrap:anywhere] motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                          {line}
                        </span>
                      </p>
                    )}
                    {shown && (
                      <ul aria-label="Who does what" className="px-2.5 pb-2 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:starting:opacity-0">
                        {busy.map((person) => (
                          <li key={person.id} className="flex min-h-7 items-center gap-2 text-[13px] leading-[18px]">
                            <Sign doing={person.doing} />
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              {person.name} <span className="text-fg-muted">is {does(person)}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                </motion.div>
              </motion.li>
            )}
        </ul>
        <p role="status" className="sr-only">
          {line || (arrived.length ? `${arrived[arrived.length - 1].name}: ${arrived[arrived.length - 1].message}` : "")}
        </p>
      </div>
    </MotionConfig>
  );
}

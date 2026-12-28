"use client";

import * as React from "react";
import { ArrowUp, FileText, Plus, Square, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

export interface PromptInputTool {
  id: string;
  label: string;
  icon?: React.ReactNode;
}

export interface PromptInputMessage {
  /** The text, without spaces at either end. */
  text: string;
  files: File[];
  /** Ids of the tools that were on. */
  tools: string[];
}

export interface PromptInputProps {
  /** Called on send. The field empties afterwards. Return false to keep the message in place. */
  onSubmit: (message: PromptInputMessage) => void | false;
  /** The text, when you control it. */
  value?: string;
  /** The text it starts with. */
  defaultValue?: string;
  /** Called with the new text. */
  onValueChange?: (value: string) => void;
  /** Text shown while the field is empty. Pass several to show them in turn. Arrow Right fills in the one on screen. */
  placeholder?: string | string[];
  /** Earlier messages, newest last. Arrow Up brings them back while the field is empty. */
  history?: string[];
  /** The most characters. A ring counts down near the end. */
  maxLength?: number;
  /** The name screen readers read for the field. */
  label?: string;
  /** Set it while the assistant answers. The send button becomes a stop button. */
  running?: boolean;
  /** Called by the stop button and by Escape while running. */
  onStop?: () => void;
  /** Lets people add files with the button, by pasting or by dropping them. */
  attachments?: boolean;
  /** File types to allow, as in the accept attribute of a file input. */
  accept?: string;
  /** The most files in one message. */
  maxFiles?: number;
  /** The largest file size in bytes. */
  maxFileSize?: number;
  /** Switches in the bottom row, such as web search. */
  tools?: PromptInputTool[];
  /** Ids of the tools that are on, when you control them. */
  activeTools?: string[];
  /** Ids of the tools that start on. */
  defaultActiveTools?: string[];
  /** Called with the ids of the tools that are on. */
  onActiveToolsChange?: (ids: string[]) => void;
  /** Anything to place beside the send button, such as a Model picker. */
  children?: React.ReactNode;
  /** The most visible lines before the field scrolls. */
  maxRows?: number;
  /** Turns it off. */
  disabled?: boolean;
  /** Extra classes for the outer element. */
  className?: string;
}

interface Attached {
  id: number;
  file: File;
  preview?: string;
}

const LINE = 22;
const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;
const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-select";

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

const ORBIT = `
@property --prompt-input-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes prompt-input-orbit { to { --prompt-input-angle: 360deg; } }`;
const PLACEHOLDER_MS = 3600;

/** Shows each text in turn, as long as the field is empty. */
function useTurns(count: number, on: boolean) {
  const [turn, setTurn] = React.useState(0);
  React.useEffect(() => {
    if (!on || count < 2) return;
    const timer = setInterval(() => setTurn((now) => now + 1), PLACEHOLDER_MS);
    return () => clearInterval(timer);
  }, [on, count]);
  return count ? turn % count : 0;
}

/** Pasted and dropped files skip the file dialog, so check them against accept here. */
function isAccepted(file: File, accept?: string) {
  const rules = accept?.split(",").map((rule) => rule.trim().toLowerCase()).filter(Boolean) ?? [];
  if (!rules.length) return true;
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

const release = (files: Attached[]) => files.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));

export function PromptInput({
  onSubmit,
  value,
  defaultValue = "",
  onValueChange,
  placeholder = "Ask anything",
  history = [],
  maxLength,
  label = "Message",
  running = false,
  onStop,
  attachments = true,
  accept,
  maxFiles = 10,
  maxFileSize,
  tools = [],
  activeTools,
  defaultActiveTools = [],
  onActiveToolsChange,
  children,
  maxRows = 8,
  disabled = false,
  className = "",
}: PromptInputProps) {
  const [text, setText] = useValue(value, defaultValue, onValueChange);
  const [toolIds, setToolIds] = useValue(activeTools, defaultActiveTools, onActiveToolsChange);
  const [files, setFiles] = React.useState<Attached[]>([]);
  const [notice, setNotice] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const fieldRef = React.useRef<HTMLTextAreaElement>(null);
  const pickerRef = React.useRef<HTMLInputElement>(null);
  const nextId = React.useRef(0);
  const filesRef = React.useRef(files);
  /* The message that lifts off after sending. */
  const [sent, setSent] = React.useState<{ id: number; text: string } | null>(null);
  /* How far back in the history the field is. 0 is a new message. */
  const [recalled, setRecalled] = React.useState(0);
  const hints = Array.isArray(placeholder) ? placeholder : [placeholder];
  const hint = hints[useTurns(hints.length, text === "" && !disabled)] ?? "";
  const left = maxLength === undefined ? undefined : maxLength - text.length;
  const nearEnd = maxLength !== undefined && left !== undefined && left <= Math.max(20, maxLength * 0.15);

  React.useEffect(() => {
    filesRef.current = files;
  }, [files]);
  React.useEffect(() => () => release(filesRef.current), []);

  const canSend = !disabled && !running && (text.trim() !== "" || files.length > 0) && (left === undefined || left >= 0);

  const addFiles = (incoming: File[]) => {
    if (!attachments || disabled || !incoming.length) return;
    const allowed = incoming.filter((file) => isAccepted(file, accept));
    const small = allowed.filter((file) => !maxFileSize || file.size <= maxFileSize);
    const added = small.slice(0, Math.max(0, maxFiles - files.length)).map((file) => ({
      id: nextId.current++,
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));
    const left = incoming.length - added.length;
    const reason =
      allowed.length < incoming.length
        ? "this file type is not allowed"
        : small.length < allowed.length
          ? "the file is too large"
          : `you can add up to ${maxFiles}`;
    setNotice(left ? `${left} ${left === 1 ? "file was" : "files were"} not added: ${reason}.` : "");
    if (added.length) setFiles([...files, ...added]);
    fieldRef.current?.focus();
  };

  const removeFile = (item: Attached) => {
    release([item]);
    setFiles(files.filter((other) => other !== item));
    setNotice("");
    fieldRef.current?.focus();
  };

  const send = () => {
    if (!canSend) return;
    if (onSubmit({ text: text.trim(), files: files.map((item) => item.file), tools: toolIds }) === false) return;
    if (text.trim()) setSent({ id: nextId.current++, text: text.trim() });
    setRecalled(0);
    release(files);
    setFiles([]);
    setNotice("");
    setText("");
    fieldRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    /* Enter also confirms a word in Japanese, Chinese and Korean input. */
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    } else if (event.key === "Escape" && running && onStop) {
      event.preventDefault();
      onStop();
    } else if (event.key === "ArrowRight" && text === "" && hints.length > 1) {
      event.preventDefault();
      setText(hint);
    } else if (event.key === "ArrowUp" && recalled < history.length && (text === "" || recalled > 0)) {
      event.preventDefault();
      setRecalled(recalled + 1);
      setText(history[history.length - 1 - recalled]);
    } else if (event.key === "ArrowDown" && recalled > 0) {
      event.preventDefault();
      setRecalled(recalled - 1);
      setText(recalled === 1 ? "" : history[history.length + 1 - recalled]);
    }
  };

  const hasFiles = (event: React.DragEvent) => attachments && !disabled && event.dataTransfer.types.includes("Files");

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        onDragOver={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setDragging(false);
          addFiles([...event.dataTransfer.files]);
        }}
        className={[
          "@container relative w-full min-w-0 rounded-[22px] bg-surface text-left text-fg shadow-[var(--shadow-card)] transition-shadow",
          "has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-select/40",
          disabled ? "opacity-60" : "",
          className,
        ].join(" ")}
      >
        <style href="readyish-prompt-input" precedence="default">
          {ORBIT}
        </style>
        {/* A light that travels around the edge while the answer is on its way. */}
        <span
          aria-hidden="true"
          style={{
            padding: 1.5,
            background: "conic-gradient(from var(--prompt-input-angle), transparent 55%, var(--select) 88%, transparent)",
            mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
            animation: "prompt-input-orbit 3s linear infinite",
            animationPlayState: running ? "running" : "paused",
          }}
          className={`pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-500 motion-reduce:!animate-none ${running ? "opacity-100" : "opacity-0"}`}
        />
        <AnimatePresence initial={false}>
          {files.length > 0 && (
            <motion.ul
              key="files"
              aria-label="Attached files"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              className="flex flex-wrap gap-2 px-3 pt-3"
            >
              <AnimatePresence initial={false} mode="popLayout">
                {files.map((item) => (
                  <motion.li
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    className="relative flex h-11 max-w-[200px] items-center gap-2 rounded-[12px] bg-subtle pl-1.5 pr-8 shadow-[0_0_0_1px_var(--border-soft)]"
                  >
                    {item.preview ? (
                      // eslint-disable-next-line @next/next/no-img-element -- A local preview, which an image service cannot read.
                      <img src={item.preview} alt="" className="size-8 shrink-0 rounded-[8px] object-cover" />
                    ) : (
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-muted text-fg-muted">
                        <FileText aria-hidden="true" className="size-4" />
                      </span>
                    )}
                    <span className="truncate text-[12px] font-medium">{item.file.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => removeFile(item)}
                      className={`absolute right-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-muted hover:text-fg ${FOCUS_RING}`}
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
          )}
        </AnimatePresence>

        {/* The hidden copy of the text sets the height, so the field grows as you type. */}
        <div className="relative mx-4 mt-3.5 text-[15px]" style={{ lineHeight: `${LINE}px` }}>
          <div
            aria-hidden="true"
            className="invisible overflow-hidden whitespace-pre-wrap [overflow-wrap:anywhere]"
            style={{ minHeight: LINE * 2, maxHeight: LINE * maxRows }}
          >
            {text + "\u200b"}
          </div>
          <textarea
            ref={fieldRef}
            aria-label={label}
            value={text}
            placeholder={hints[0]}
            disabled={disabled}
            onChange={(event) => {
              setRecalled(0);
              setText(event.target.value);
            }}
            onKeyDown={handleKeyDown}
            onPaste={(event) => {
              const pasted = [...event.clipboardData.files];
              if (!attachments || !pasted.length) return;
              event.preventDefault();
              addFiles(pasted);
            }}
            className="absolute inset-0 size-full resize-none overflow-y-auto bg-transparent p-0 text-fg outline-none [overflow-wrap:anywhere] placeholder:text-transparent"
          />
          {/* Drawn on top, so one hint can roll into the next. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden" style={{ height: LINE }}>
            <AnimatePresence initial={false}>
              {text === "" && (
                <motion.span
                  key={hint}
                  initial={{ y: LINE * 0.8, opacity: 0, filter: "blur(3px)" }}
                  animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                  exit={{ y: LINE * -0.8, opacity: 0, filter: "blur(3px)", transition: { duration: hints.length > 1 ? 0.3 : 0 } }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: sent ? 0.3 : 0 }}
                  className="absolute inset-0 truncate text-fg-subtle"
                >
                  {hint}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          {/* A copy of the message lifts off towards the conversation. */}
          {/* AnimatePresence keeps the start of the animation, also inside a page that turns first animations off. */}
          <AnimatePresence>
          {sent && (
            <motion.div
              key={sent.id}
              aria-hidden="true"
              initial={{ opacity: 1, y: 0, scale: 1 }}
              animate={{ opacity: [1, 1, 0], y: -52, scale: 0.96 }}
              transition={{ duration: 0.55, ease: [0.5, 0, 0.2, 1] }}
              onAnimationComplete={() => setSent(null)}
              style={{ maxHeight: LINE * maxRows }}
              className="pointer-events-none absolute inset-x-0 top-0 origin-left overflow-hidden whitespace-pre-wrap [overflow-wrap:anywhere]"
            >
              {sent.text}
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        <p role="status" className={notice ? "px-4 pt-1.5 text-[12px] text-danger-text" : "sr-only"}>
          {notice}
        </p>

        <div className="flex items-center gap-1 p-2">
          {attachments && (
            <>
              <input
                ref={pickerRef}
                type="file"
                multiple={maxFiles > 1}
                accept={accept}
                hidden
                onChange={(event) => {
                  addFiles([...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                aria-label="Attach files"
                disabled={disabled}
                onClick={() => pickerRef.current?.click()}
                className={`flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-muted hover:text-fg disabled:pointer-events-none ${FOCUS_RING}`}
              >
                <Plus aria-hidden="true" className="size-[18px]" />
              </button>
            </>
          )}
          {tools.map((tool) => {
            const on = toolIds.includes(tool.id);
            return (
              <button
                key={tool.id}
                type="button"
                aria-label={tool.label}
                aria-pressed={on}
                title={tool.label}
                disabled={disabled}
                onClick={() => setToolIds(on ? toolIds.filter((id) => id !== tool.id) : [...toolIds, tool.id])}
                className={[
                  "flex h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition-colors disabled:pointer-events-none [&_svg]:size-4",
                  on ? "bg-select-soft text-select-text" : "text-fg-muted hover:bg-muted hover:text-fg",
                  FOCUS_RING,
                ].join(" ")}
              >
                <span className={`flex motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.34,1.8,0.64,1)] ${on ? "-rotate-6 scale-110" : ""}`}>{tool.icon}</span>
                {/* Narrow composers keep only the icon. */}
                <span className={tool.icon ? "hidden @md:inline" : ""}>{tool.label}</span>
              </button>
            );
          })}
          <div className="ml-auto flex min-w-0 items-center gap-1">
            {children}
            {nearEnd && maxLength !== undefined && left !== undefined && (
              <span
                role="status"
                className={`flex items-center gap-1.5 px-1 text-[12px] tabular-nums motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:starting:scale-75 motion-safe:starting:opacity-0 ${left < 0 ? "text-danger-text" : "text-fg-subtle"}`}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 -rotate-90">
                  <circle cx="10" cy="10" r="8" fill="none" stroke="var(--track)" strokeWidth="2.5" />
                  <circle
                    cx="10"
                    cy="10"
                    r="8"
                    fill="none"
                    stroke={left < 0 ? "var(--danger)" : "var(--warning)"}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={`${Math.min(100, (text.length / maxLength) * 100)} 100`}
                    className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-200"
                  />
                </svg>
                {left}
                <span className="sr-only"> characters left</span>
              </span>
            )}
            <motion.button
              type={running ? "button" : "submit"}
              aria-label={running ? "Stop" : "Send"}
              disabled={running ? !onStop : !canSend}
              onClick={running ? onStop : undefined}
              whileTap={{ scale: 0.92 }}
              className={`relative ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[image:var(--grad-primary)] text-[var(--inverse-fg)] shadow-[var(--shadow-btn-primary)] transition-opacity focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:cursor-default disabled:opacity-35 ${FOCUS_RING}`}
            >
              <AnimatePresence initial={false}>
                <motion.span
                  key={running ? "stop" : "send"}
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.4 }}
                  className="absolute"
                >
                  {running ? (
                    <Square aria-hidden="true" className="size-3.5 fill-current" />
                  ) : (
                    <ArrowUp aria-hidden="true" className="size-[18px]" />
                  )}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </div>
        </div>

        {dragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[inherit] border-2 border-dashed border-select bg-select-soft text-[14px] font-medium text-select-text">
            Drop files to attach them
          </div>
        )}
      </form>
    </MotionConfig>
  );
}

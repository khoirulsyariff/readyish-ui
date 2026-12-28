"use client";

import * as React from "react";
import { CircleAlert, File, FileArchive, FileCode, FileImage, FileMusic, FileSpreadsheet, FileText, FileVideo, RotateCcw, X } from "lucide-react";

export interface AttachmentProps {
  /** The file name with its extension. The extension picks the icon. */
  name: string;
  /** The size in bytes. */
  size?: number;
  /** A small picture in place of the icon. */
  previewUrl?: string;
  /** Where the upload stands. */
  status?: "uploading" | "ready" | "error";
  /** Upload progress from 0 to 100. Without it, the ring turns. */
  progress?: number;
  /** What went wrong, shown when status is "error". */
  error?: string;
  /** Makes the name a link to the file. */
  href?: string;
  /** Called when someone presses the name. */
  onOpen?: () => void;
  /** Adds a retry button when status is "error". */
  onRetry?: () => void;
  /** Adds a remove button. */
  onRemove?: () => void;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const ICON_BUTTON = `relative z-10 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-muted hover:text-fg ${FOCUS_RING}`;

const KINDS: [typeof File, string][] = [
  [FileText, "pdf doc docx txt md rtf pages"],
  [FileSpreadsheet, "csv tsv xls xlsx numbers"],
  [FileImage, "png jpg jpeg gif webp svg heic avif"],
  [FileVideo, "mp4 mov webm mkv"],
  [FileMusic, "mp3 wav m4a flac ogg"],
  [FileArchive, "zip rar 7z gz tar"],
  [FileCode, "js jsx ts tsx json html css py rb go rs java sh sql yml yaml"],
];

const extensionOf = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "");
function renderIcon(extension: string) {
  const icon = KINDS.find(([, list]) => list.split(" ").includes(extension.toLowerCase()))?.[0] ?? File;
  return React.createElement(icon, { "aria-hidden": true, className: "size-[18px]" });
}

function formatSize(bytes: number) {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit && value < 10 ? value.toFixed(1).replace(/\.0$/, "") : Math.round(value)} ${units[unit]}`;
}

/* One color per kind of file, so a row of files is easy to scan. */
const TINTS: [string, string][] = [
  ["var(--danger)", "pdf"],
  ["var(--series-2)", "csv tsv xls xlsx numbers"],
  ["var(--series-1)", "doc docx txt md rtf pages"],
  ["var(--warning)", "zip rar 7z gz tar mp3 wav m4a flac ogg"],
];
const tintOf = (extension: string) => TINTS.find(([, list]) => list.split(" ").includes(extension.toLowerCase()))?.[0] ?? "var(--series-3)";
const SHAKE = "@keyframes attachment-shake { 0%, 100% { translate: 0 } 20% { translate: -5px } 45% { translate: 4px } 70% { translate: -2px } }";
const CHECK_MS = 1100;

/** A check mark that draws itself. */
function DrawnCheck({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path
        d="M3.5 8.6 6.7 11.6 12.5 4.9"
        pathLength={1}
        className="[stroke-dasharray:1] motion-safe:transition-[stroke-dashoffset] motion-safe:delay-100 motion-safe:duration-300 motion-safe:ease-out motion-safe:starting:[stroke-dashoffset:1]"
      />
    </svg>
  );
}

/** True for a moment after an upload finishes. */
function useJustFinished(status: AttachmentProps["status"]) {
  const [before, setBefore] = React.useState(status);
  const [fresh, setFresh] = React.useState(false);
  if (before !== status) {
    setBefore(status);
    setFresh(before === "uploading" && status === "ready");
  }
  React.useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(false), CHECK_MS);
    return () => clearTimeout(timer);
  }, [fresh]);
  return fresh;
}

function ProgressRing({ progress }: { progress?: number }) {
  const known = progress !== undefined;
  const share = known ? Math.max(0, Math.min(100, progress)) : 28;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 -rotate-90 ${known ? "" : "animate-spin"}`}>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="var(--track-strong)" strokeWidth="3" />
      <circle
        cx="12"
        cy="12"
        r="9.5"
        fill="none"
        stroke="var(--select)"
        strokeWidth="3"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${share} 100`}
        className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-300"
      />
    </svg>
  );
}

export function Attachment({
  name,
  size,
  previewUrl,
  status = "ready",
  progress,
  error = "The upload failed",
  href,
  onOpen,
  onRetry,
  onRemove,
  className = "",
}: AttachmentProps) {
  const extension = extensionOf(name);
  /* The end of a name often tells files apart, so only the middle is shortened. */
  const stem = extension ? name.slice(0, -extension.length - 1) : name;
  const tail = stem.length > 10 ? stem.slice(-4) : "";
  const head = tail ? stem.slice(0, -4) : stem;
  const uploading = status === "uploading";
  const failed = status === "error";
  const fresh = useJustFinished(status);
  const detail = [extension.toUpperCase(), size !== undefined && formatSize(size)].filter(Boolean).join(" · ");
  const note = failed ? error : uploading ? (progress === undefined ? "Uploading" : `Uploading, ${Math.round(progress)}%`) : detail;

  const title = (
    <span aria-hidden="true" className="flex min-w-0">
      <span className="truncate whitespace-pre">{head}</span>
      <span className="shrink-0 whitespace-pre">
        {tail}
        {extension && `.${extension}`}
      </span>
    </span>
  );
  const openable = status === "ready" && (href || onOpen);
  /* The link covers the whole card, below the other buttons. */
  const openClass =
    "block w-full cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-2 focus-visible:after:ring-select";

  return (
    <div
      role="group"
      aria-label={name}
      className={[
        "relative isolate flex h-14 w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-[16px] bg-surface pl-2 pr-2 text-left text-fg transition-[box-shadow,translate] duration-200",
        failed ? "shadow-[0_0_0_1px_var(--danger)]" : "shadow-[var(--shadow-btn-secondary)] dark:shadow-[0_0_0_1px_var(--border)]",
        openable ? "hover:shadow-[var(--shadow-card)] motion-safe:hover:-translate-y-px" : "",
        className,
      ].join(" ")}
      style={failed ? { animation: "attachment-shake 380ms ease-out" } : undefined}
    >
      <style href="readyish-attachment" precedence="default">
        {SHAKE}
      </style>
      {/* The card fills up while the file is on its way, then lets go of the color. */}
      <span
        aria-hidden="true"
        style={{ transform: `scaleX(${uploading ? Math.max(0, Math.min(100, progress ?? 0)) / 100 : status === "ready" ? 1 : 0})` }}
        className={`pointer-events-none absolute inset-0 -z-10 origin-left motion-safe:transition-[transform,opacity,background-color] motion-safe:duration-300 ${fresh ? "bg-success-soft" : "bg-select-soft"} ${uploading || fresh ? "opacity-100" : "opacity-0"}`}
      />
      <span
        style={!failed && !uploading && !fresh && !previewUrl ? { color: tintOf(extension), background: `color-mix(in srgb, ${tintOf(extension)} 12%, transparent)` } : undefined}
        className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] ${failed ? "bg-danger-soft text-danger-text" : uploading || fresh ? "" : "bg-subtle"}`}
      >
        {uploading ? (
          <ProgressRing progress={progress} />
        ) : failed ? (
          <CircleAlert aria-hidden="true" className="size-[18px]" />
        ) : fresh ? (
          <DrawnCheck className="size-5 text-success-text" />
        ) : previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Works in any React app, not only Next.js.
          <img
            src={previewUrl}
            alt=""
            className="size-full object-cover motion-safe:transition-[opacity,scale] motion-safe:duration-300 motion-safe:starting:scale-125 motion-safe:starting:opacity-0"
          />
        ) : (
          renderIcon(extension)
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium leading-[18px]" title={name}>
          {openable ? (
            href ? (
              <a href={href} onClick={onOpen} aria-label={`Open ${name}`} className={openClass}>
                {title}
              </a>
            ) : (
              <button type="button" onClick={onOpen} aria-label={`Open ${name}`} className={openClass}>
                {title}
              </button>
            )
          ) : (
            title
          )}
        </span>
        {note && (
          <span className={`block truncate text-[12px] leading-4 tabular-nums ${failed ? "text-danger-text" : "text-fg-subtle"}`}>{note}</span>
        )}
        {/* Reads out the start, the end and errors, but not every percent. */}
        <span role="status" className="sr-only">
          {uploading ? `Uploading ${name}` : failed ? `${name}: ${error}` : ""}
        </span>
      </span>
      {(onRemove || (failed && onRetry)) && (
        <span className="flex shrink-0">
          {failed && onRetry && (
            <button type="button" aria-label={`Upload ${name} again`} title="Upload again" onClick={onRetry} className={ICON_BUTTON}>
              <RotateCcw aria-hidden="true" className="size-4" />
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              aria-label={uploading ? `Cancel the upload of ${name}` : `Remove ${name}`}
              title={uploading ? "Cancel" : "Remove"}
              onClick={onRemove}
              className={ICON_BUTTON}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
        </span>
      )}
    </div>
  );
}

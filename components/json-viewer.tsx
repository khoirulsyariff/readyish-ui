"use client";

import * as React from "react";
import { ChevronRight, ChevronDown, ChevronUp, Search } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export interface JsonViewerProps {
  /** Any JSON data: an object, a list or a single value. */
  data: unknown;
  /** Says what the data is, such as "Loan record". */
  label?: string;
  /** How many levels are open at the start. */
  defaultDepth?: number;
  /** Shows the search field. */
  search?: boolean;
  /** Called with the path and the value of the line someone picks. */
  onPick?: (path: string, value: unknown) => void;
  /** The tallest the lines get, in pixels, before they scroll. */
  maxHeight?: number;
  /** Extra classes for the outer element. */
  className?: string;
}

interface Line {
  path: string;
  name: string;
  value: unknown;
  /** Paths of everything around it, from the outside in. */
  parents: string[];
  kids: number | null;
}

interface Tree {
  /** The lines directly inside each path. The top level has the empty path. */
  inside: ReadonlyMap<string, Line[]>;
  open: ReadonlySet<string>;
  picked: string;
  query: string;
  still: boolean;
  press: (line: Line) => void;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
const entriesOf = (value: unknown): [string | number, unknown][] | null =>
  Array.isArray(value) ? value.map((item, index) => [index, item]) : value !== null && typeof value === "object" ? Object.entries(value) : null;
const join = (path: string, key: string | number) =>
  typeof key === "number" ? `${path}[${key}]` : /^[A-Za-z_$][\w$]*$/.test(key) ? (path ? `${path}.${key}` : key) : `${path}[${JSON.stringify(key)}]`;
const write = (value: unknown) => JSON.stringify(value) ?? String(value);

function collect(value: unknown, path = "", parents: string[] = []): Line[] {
  return (entriesOf(value) ?? []).flatMap(([key, item]) => {
    const own = join(path, key);
    return [{ path: own, name: String(key), value: item, parents, kids: entriesOf(item)?.length ?? null }, ...collect(item, own, [...parents, own])];
  });
}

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

/** Text with the searched part marked. */
function Marked({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-warning/30 text-inherit">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

const parentOf = (line: Line) => line.parents[line.parents.length - 1] ?? "";

function Branch({ parent, tree }: { parent: string; tree: Tree }) {
  return (tree.inside.get(parent) ?? []).map((line) => {
    const folder = line.kids !== null;
    const isList = Array.isArray(line.value);
    const open = folder && tree.open.has(line.path);
    const size = isList ? `${line.kids} ${line.kids === 1 ? "item" : "items"}` : `${line.kids} ${line.kids === 1 ? "field" : "fields"}`;
    const text = folder ? size : write(line.value);
    const color = typeof line.value === "string" ? "text-success-text" : typeof line.value === "number" ? "text-select-text" : "text-warning-text";
    const picked = tree.picked === line.path;
    return (
      <li
        key={line.path}
        role="treeitem"
        aria-label={`${line.name}: ${text}`}
        aria-level={line.parents.length + 1}
        aria-expanded={line.kids ? open : undefined}
        aria-selected={picked}
        tabIndex={picked ? 0 : -1}
        data-path={line.path}
        className="outline-none focus-visible:[&>div:first-child]:shadow-[inset_0_0_0_2px_var(--select)]"
      >
        <div
          onClick={() => tree.press(line)}
          style={{ paddingLeft: 6 + line.parents.length * 16 }}
          className={`flex min-h-7 cursor-default items-start gap-1 rounded-[8px] py-1 pr-2 transition-colors ${picked ? "bg-select-soft" : "hover:bg-subtle"}`}
        >
          <span className="grid h-5 w-4 shrink-0 place-items-center text-fg-subtle">
            {Boolean(line.kids) && (
              <ChevronRight aria-hidden="true" className={`size-3.5 motion-safe:transition-[rotate] motion-safe:duration-200 ${open ? "rotate-90" : ""}`} />
            )}
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className={/^\d+$/.test(line.name) ? "text-fg-subtle" : "text-fg"}>
              <Marked text={line.name} query={tree.query} />
            </span>
            <span className="text-fg-subtle">: </span>
            {folder ? (
              <span className="text-fg-subtle">
                {isList ? "[" : "{"}
                {line.kids ? ` ${size} ` : ""}
                {isList ? "]" : "}"}
              </span>
            ) : (
              <span className={color}>
                <Marked text={text} query={tree.query} />
              </span>
            )}
          </span>
        </div>
        <AnimatePresence initial={false}>
          {open && Boolean(line.kids) && (
            <motion.ul
              role="group"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: tree.still ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <Branch parent={line.path} tree={tree} />
            </motion.ul>
          )}
        </AnimatePresence>
      </li>
    );
  });
}

export function JsonViewer({ data, label = "JSON", defaultDepth = 1, search = true, onPick, maxHeight = 320, className = "" }: JsonViewerProps) {
  const reduced = useReducedMotion();
  const lines = React.useMemo<Line[]>(
    () => (data === undefined ? [] : entriesOf(data) ? collect(data) : [{ path: label, name: label, value: data, parents: [], kids: null }]),
    [data, label],
  );
  const inside = React.useMemo(() => {
    const groups = new Map<string, Line[]>();
    lines.forEach((line) => groups.set(parentOf(line), [...(groups.get(parentOf(line)) ?? []), line]));
    return groups;
  }, [lines]);
  const [open, setOpen] = React.useState<ReadonlySet<string>>(() => new Set(lines.filter((line) => line.kids && line.parents.length < defaultDepth).map((line) => line.path)));
  const [chosen, setChosen] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [hit, setHit] = React.useState(0);
  const [copied, setCopied] = React.useState<string | null>(null);
  const treeRef = React.useRef<HTMLUListElement>(null);
  const boxRef = React.useRef<HTMLDivElement>(null);

  const find = (text: string) => {
    const low = text.trim().toLowerCase();
    return low ? lines.filter((line) => line.name.toLowerCase().includes(low) || (line.kids === null && write(line.value).toLowerCase().includes(low))) : [];
  };
  const hits = find(query);
  const picked = lines.find((line) => line.path === chosen) ?? lines[0];
  const shown = lines.filter((line) => line.parents.every((path) => open.has(path)));

  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  /* Brings the picked line into view, once the lines around it have unfolded. */
  React.useEffect(() => {
    if (!chosen) return;
    const timer = setTimeout(() => {
      const box = boxRef.current;
      const row = box?.querySelector<HTMLElement>(`[data-path="${CSS.escape(chosen)}"] > div`);
      if (!box || !row) return;
      const [outer, inner] = [box.getBoundingClientRect(), row.getBoundingClientRect()];
      const by = inner.top < outer.top + 8 ? inner.top - outer.top - 40 : inner.bottom > outer.bottom - 8 ? inner.bottom - outer.bottom + 40 : 0;
      if (by) box.scrollBy({ top: by, behavior: reduced ? "auto" : "smooth" });
    }, 260);
    return () => clearTimeout(timer);
  }, [chosen, reduced]);

  const pick = (line: Line) => {
    setChosen(line.path);
    onPick?.(line.path, line.value);
  };
  const toggle = (line: Line, next: boolean) => {
    if (!line.kids) return;
    setOpen(new Set(next ? [...open, line.path] : [...open].filter((path) => path !== line.path)));
  };
  /* Opens everything around a match and picks it. */
  const goTo = (list: Line[], index: number) => {
    const line = list[(index + list.length) % list.length];
    if (!line) return;
    setHit((index + list.length) % list.length);
    setOpen(new Set([...open, ...line.parents]));
    pick(line);
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    const at = shown.indexOf(picked);
    const isOpen = open.has(picked.path);
    const focus = (line: Line | undefined) => {
      if (!line) return;
      pick(line);
      treeRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(line.path)}"]`)?.focus({ preventScroll: true });
    };
    const act = {
      ArrowDown: () => focus(shown[at + 1]),
      ArrowUp: () => focus(shown[at - 1]),
      Home: () => focus(shown[0]),
      End: () => focus(shown[shown.length - 1]),
      ArrowRight: () => (picked.kids && !isOpen ? toggle(picked, true) : isOpen && focus(shown[at + 1])),
      ArrowLeft: () => (picked.kids && isOpen ? toggle(picked, false) : focus(lines.find((line) => line.path === parentOf(picked)))),
      Enter: () => toggle(picked, !isOpen),
      " ": () => toggle(picked, !isOpen),
    }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  };
  const copy = async (what: "path" | "value") => {
    try {
      await navigator.clipboard.writeText(what === "path" ? picked.path : typeof picked.value === "string" ? picked.value : (JSON.stringify(picked.value, null, 2) ?? ""));
      setCopied(what);
    } catch {
      setCopied(null);
    }
  };
  const tree: Tree = {
    inside,
    /* A line that is not in view cannot be reached with Tab, so the closed parent takes its place. */
    picked: picked ? (picked.parents.find((path) => !open.has(path)) ?? picked.path) : "",
    open,
    query: query.trim(),
    still: Boolean(reduced),
    press: (line) => {
      pick(line);
      toggle(line, !open.has(line.path));
    },
  };
  const step = `grid size-8 shrink-0 place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`;

  return (
    <section aria-label={label} className={`w-full min-w-0 overflow-hidden rounded-[22px] bg-surface text-left text-[13px] leading-5 text-fg shadow-[var(--shadow-card)] ${className}`}>
      {search && (
        <div className="flex h-12 items-center gap-1 border-b border-border pl-4 pr-2">
          <Search aria-hidden="true" className="size-4 shrink-0 text-fg-subtle" />
          <input
            type="text"
            value={query}
            placeholder="Find a key or a value"
            aria-label={`Search in ${label}`}
            onChange={(event) => {
              setQuery(event.target.value);
              goTo(find(event.target.value), 0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") goTo(hits, hit + (event.shiftKey ? -1 : 1));
              if (event.key === "Escape") setQuery("");
            }}
            className="h-9 min-w-0 flex-1 bg-transparent px-1.5 outline-none placeholder:text-fg-subtle"
          />
          <p role="status" className="shrink-0 text-[12px] tabular-nums text-fg-muted">
            {query.trim() && (hits.length ? `${Math.min(hit, hits.length - 1) + 1} of ${hits.length}` : "No match")}
          </p>
          {hits.length > 1 && (
            <>
              <button type="button" aria-label="Match before" onClick={() => goTo(hits, hit - 1)} className={step}>
                <ChevronUp aria-hidden="true" className="size-4" />
              </button>
              <button type="button" aria-label="Next match" onClick={() => goTo(hits, hit + 1)} className={`-ml-1 ${step}`}>
                <ChevronDown aria-hidden="true" className="size-4" />
              </button>
            </>
          )}
        </div>
      )}
      <div ref={boxRef} style={{ maxHeight }} className="overflow-y-auto overscroll-contain p-2">
        {lines.length ? (
          <ul ref={treeRef} role="tree" aria-label={label} onKeyDown={handleKeyDown} className="font-mono text-[12px]">
            <Branch parent="" tree={tree} />
          </ul>
        ) : (
          <p className="py-6 text-center text-fg-muted">No data</p>
        )}
      </div>
      {picked && (
        <div className="flex min-h-12 items-center gap-1 border-t border-border py-2 pl-4 pr-2">
          <p title={picked.path} className="min-w-0 flex-1 truncate font-mono text-[12px] text-fg-muted">
            {picked.path}
          </p>
          {(["path", "value"] as const).map((what) => (
            <button key={what} type="button" onClick={() => copy(what)} className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors hover:bg-subtle ${FOCUS}`}>
              {copied === what && <DrawnCheck className="size-3.5 text-success-text" />}
              {copied === what ? "Copied" : `Copy ${what}`}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

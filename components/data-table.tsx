"use client";

import * as React from "react";
import { ArrowUp, X } from "lucide-react";
import { MotionConfig, motion } from "motion/react";

export interface DataTableColumn<Row> {
  /** A unique name for this column. */
  id: string;
  /** The heading. */
  header: string;
  /** What to show and to sort by. Columns with numbers line up on the right. */
  value: (row: Row) => string | number;
  /** Turns a number into text, also in the totals. */
  format?: (value: number) => string;
  /** Shows something other than the plain value. */
  render?: (row: Row) => React.ReactNode;
  /** Adds the numbers up at the foot: all rows, or just the selected ones. */
  total?: boolean;
}

export interface DataTableSort {
  /** The id of the column. */
  column: string;
  direction: "up" | "down";
}

export interface DataTableAction {
  label: string;
  /** Called with the ids of the selected rows. */
  onAction: (ids: string[]) => void;
}

export interface DataTableProps<Row extends { id: string }> {
  /** The columns, from left to right. The first one names the row and stays in view. */
  columns: DataTableColumn<Row>[];
  /** The records. Each one needs an id. */
  rows: Row[];
  /** Says what the table lists, such as "Members". */
  label: string;
  /** The sorting, when you control it. Use null for the order of your rows. */
  sort?: DataTableSort | null;
  /** The sorting it starts with. */
  defaultSort?: DataTableSort | null;
  /** Called when someone sorts by a column. */
  onSortChange?: (sort: DataTableSort | null) => void;
  /** Ids of the selected rows, when you control them. */
  selectedIds?: string[];
  /** The selection it starts with. */
  defaultSelectedIds?: string[];
  /** Called with the new selection. */
  onSelectionChange?: (ids: string[]) => void;
  /** Buttons that appear while rows are selected. */
  actions?: DataTableAction[];
  /** The tallest the table gets, in pixels, before it scrolls. */
  maxHeight?: number;
  /** Shown when there are no rows. */
  emptyMessage?: string;
  /** Extra classes for the outer element. */
  className?: string;
}

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-select";
/* Opaque in every theme, because rows pass behind these cells. */
const SOLID = "[background:linear-gradient(var(--surface),var(--surface))_var(--bg)]";
const plain = (value: number) => value.toLocaleString("en-US");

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

/** Rolls each digit to its new value. Screen readers get the plain text. */
function RollingText({ text }: { text: string }) {
  return (
    <span className="inline-flex tabular-nums">
      <span className="sr-only">{text}</span>
      {[...text].map((char, index) => {
        /* Counted from the end, so a digit keeps its place when the number grows. */
        const place = text.length - index;
        if (!/\d/.test(char)) {
          return (
            <span key={`${place}-${char}`} aria-hidden="true" className="select-none whitespace-pre">
              {char}
            </span>
          );
        }
        return (
          <span key={place} aria-hidden="true" className="relative select-none overflow-hidden">
            <span className="invisible">0</span>
            <span
              style={{ transform: `translateY(${Number(char) * -10}%)` }}
              className="absolute inset-x-0 top-0 flex flex-col text-center motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
            >
              {Array.from({ length: 10 }, (_, digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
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

function Tick({ checked, mixed = false, label, inputRef, onChange }: { checked: boolean; mixed?: boolean; label: string; inputRef?: React.RefObject<HTMLInputElement | null>; onChange: (range: boolean) => void }) {
  return (
    <span className="relative -my-2 grid size-8 shrink-0 place-items-center">
      <input
        ref={inputRef}
        type="checkbox"
        aria-label={label}
        aria-checked={mixed ? "mixed" : checked}
        checked={checked}
        onChange={(event) => onChange((event.nativeEvent as MouseEvent).shiftKey)}
        className="peer absolute inset-0 size-full cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none grid size-[18px] place-items-center rounded-[6px] transition-[background-color,box-shadow] duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-select peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--surface)] ${checked || mixed ? "bg-select text-white" : "shadow-[inset_0_0_0_1.5px_var(--track-strong)] peer-hover:shadow-[inset_0_0_0_1.5px_var(--fg-subtle)]"}`}
      >
        {checked ? <DrawnCheck className="size-3.5" /> : mixed && <span className="h-0.5 w-2 rounded-full bg-current" />}
      </span>
    </span>
  );
}

export function DataTable<Row extends { id: string }>({
  columns,
  rows,
  label,
  sort,
  defaultSort = null,
  onSortChange,
  selectedIds,
  defaultSelectedIds = [],
  onSelectionChange,
  actions = [],
  maxHeight = 340,
  emptyMessage = "Nothing here yet",
  className = "",
}: DataTableProps<Row>) {
  const [order, setOrder] = useValue(sort, defaultSort, onSortChange);
  const [selected, setSelected] = useValue(selectedIds, defaultSelectedIds, onSelectionChange);
  const [shifted, setShifted] = React.useState(false);
  /* The row that was ticked last. Shift ticks everything from there. */
  const [anchor, setAnchor] = React.useState<string | null>(null);
  const allRef = React.useRef<HTMLInputElement>(null);
  const barRef = React.useRef<HTMLDivElement>(null);

  const sorting = order && columns.find((column) => column.id === order.column);
  const sorted = sorting
    ? [...rows].sort((a, b) => {
        const [one, two] = [sorting.value(a), sorting.value(b)];
        const gap = typeof one === "number" && typeof two === "number" ? one - two : String(one).localeCompare(String(two), "en", { numeric: true });
        return order.direction === "up" ? gap : -gap;
      })
    : rows;
  const picked = sorted.filter((row) => selected.includes(row.id));
  const counted = picked.length ? picked : rows;
  const isNumber = (column: DataTableColumn<Row>) => rows.length > 0 && typeof column.value(rows[0]) === "number";
  const textOf = (column: DataTableColumn<Row>, value: string | number) => (typeof value === "number" ? (column.format ?? plain)(value) : value);

  /* The bar empties when the selection does. Focus must not go with it. */
  React.useLayoutEffect(() => {
    if (!picked.length && barRef.current?.contains(document.activeElement)) allRef.current?.focus({ preventScroll: true });
  }, [picked.length]);

  const sortBy = (id: string) => {
    if (order?.column !== id) setOrder({ column: id, direction: "up" });
    else setOrder(order.direction === "up" ? { column: id, direction: "down" } : null);
  };
  const toggle = (id: string, range: boolean) => {
    const on = !selected.includes(id);
    const [from, to] = [sorted.findIndex((row) => row.id === (range ? anchor : id)), sorted.findIndex((row) => row.id === id)];
    const ids = from < 0 ? [id] : sorted.slice(Math.min(from, to), Math.max(from, to) + 1).map((row) => row.id);
    setAnchor(id);
    setSelected(on ? [...new Set([...selected, ...ids])] : selected.filter((item) => !ids.includes(item)));
  };
  const edge = `transition-shadow duration-200 ${shifted ? "shadow-[8px_0_10px_-10px_rgb(0_0_0/0.35)]" : ""}`;

  return (
    <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 420, damping: 40 }}>
      <section aria-label={label} className={`w-full min-w-0 overflow-hidden rounded-[22px] bg-surface text-left text-[13px] text-fg shadow-[var(--shadow-card)] ${className}`}>
        <motion.div layoutScroll onScroll={(event) => setShifted(event.currentTarget.scrollLeft > 0)} style={{ maxHeight }} className="relative overflow-auto overscroll-x-contain">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                {columns.map((column, index) => {
                  const direction = order?.column === column.id ? order.direction : undefined;
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={direction ? (direction === "up" ? "ascending" : "descending") : "none"}
                      className={`sticky top-0 border-b border-border px-2 py-1.5 font-normal last:pr-4 ${SOLID} ${index ? "z-10" : `left-0 z-20 pl-3 ${edge}`}`}
                    >
                      <span className={`flex items-center gap-1 ${isNumber(column) ? "justify-end" : ""}`}>
                        {index === 0 && (
                          <Tick
                            inputRef={allRef}
                            label="Select all rows"
                            checked={rows.length > 0 && picked.length === rows.length}
                            mixed={picked.length > 0 && picked.length < rows.length}
                            onChange={() => setSelected(picked.length === rows.length ? [] : rows.map((row) => row.id))}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => sortBy(column.id)}
                          className={`group/sort flex h-8 items-center gap-1 whitespace-nowrap rounded-[8px] px-1.5 text-[12px] transition-colors hover:text-fg ${isNumber(column) ? "-mr-1.5 flex-row-reverse" : "-ml-0.5"} ${direction ? "font-medium text-fg" : "text-fg-muted"} ${FOCUS}`}
                        >
                          {column.header}
                          <ArrowUp
                            aria-hidden="true"
                            className={`size-3.5 motion-safe:transition-[rotate,opacity] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] ${direction === "down" ? "rotate-180" : ""} ${direction ? "" : "opacity-0 group-hover/sort:opacity-50"}`}
                          />
                        </button>
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => {
                const on = selected.includes(row.id);
                /* The first cell scrolls over the others, so it paints the row color on something solid. */
                const tone = on ? "[background:linear-gradient(var(--select-soft),var(--select-soft))_var(--bg)]" : `${SOLID} group-hover:[background:linear-gradient(var(--subtle),var(--subtle))_var(--bg)]`;
                return (
                  <motion.tr key={row.id} layout="position" className="group">
                    {columns.map((column, index) => {
                      const value = column.value(row);
                      const shown = column.render ? column.render(row) : textOf(column, value);
                      return index === 0 ? (
                        <th key={column.id} scope="row" className={`sticky left-0 z-[1] h-11 py-0 pl-3 pr-2 text-left font-medium ${tone} ${edge}`}>
                          <span className="flex items-center gap-2">
                            <Tick label={`Select ${value}`} checked={on} onChange={(range) => toggle(row.id, range)} />
                            <span className="min-w-24 max-w-56 [overflow-wrap:anywhere]">{shown}</span>
                          </span>
                        </th>
                      ) : (
                        <td key={column.id} className={`h-11 whitespace-nowrap px-2 last:pr-4 ${tone} ${typeof value === "number" ? "text-right tabular-nums" : "text-fg-muted"}`}>
                          {shown}
                        </td>
                      );
                    })}
                  </motion.tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-10 text-center text-fg-muted">
                    {emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && columns.some((column) => column.total) && (
              <tfoot>
                <tr>
                  {columns.map((column, index) => (
                    <td
                      key={column.id}
                      className={`sticky bottom-0 h-10 whitespace-nowrap border-t border-border px-2 last:pr-4 ${SOLID} ${index ? "z-10 text-right font-medium" : `left-0 z-20 pl-[52px] text-[12px] text-fg-muted ${edge}`}`}
                    >
                      {index === 0
                        ? picked.length
                          ? "Total of selected"
                          : "Total"
                        : column.total && <RollingText text={textOf(column, counted.reduce((sum, row) => sum + Number(column.value(row)), 0))} />}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </motion.div>
        <div className="flex min-h-12 items-center gap-2 border-t border-border py-2 pl-5 pr-3">
          <p role="status" className={`min-w-0 flex-1 text-[12px] transition-colors duration-200 ${picked.length ? "font-medium text-select-text" : "text-fg-muted"}`}>
            <RollingText text={picked.length ? `${picked.length} of ${rows.length} selected` : `${rows.length} ${rows.length === 1 ? "row" : "rows"}`} />
          </p>
          <div
            ref={barRef}
            inert={!picked.length}
            className={`flex flex-wrap items-center justify-end gap-1.5 motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out ${picked.length ? "" : "translate-y-1 opacity-0"}`}
          >
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => action.onAction(picked.map((row) => row.id))}
                className={`h-8 rounded-full bg-subtle px-3 text-[12px] font-medium transition-colors hover:bg-muted motion-safe:active:scale-[0.97] ${FOCUS}`}
              >
                {action.label}
              </button>
            ))}
            <button type="button" aria-label="Clear the selection" onClick={() => setSelected([])} className={`grid size-8 place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${FOCUS}`}>
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}

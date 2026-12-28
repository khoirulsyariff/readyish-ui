"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, Copy, Pencil, Sparkles, Trash2 } from "lucide-react";

export interface DropdownItem {
  id: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  icon?: React.ReactNode;
  onSelect?: () => void;
}

export interface DropdownMenuProps {
  label?: string;
  items?: DropdownItem[];
  className?: string;
}

const DEFAULT_ITEMS: DropdownItem[] = [
  { id: "edit", label: "Edit prompt", shortcut: "⌘E", icon: <Pencil className="h-3.5 w-3.5" /> },
  { id: "duplicate", label: "Duplicate run", shortcut: "⌘D", icon: <Copy className="h-3.5 w-3.5" /> },
  { id: "improve", label: "Optimize with AI", shortcut: "⌘I", icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: "delete", label: "Delete thread", shortcut: "⌫", danger: true, icon: <Trash2 className="h-3.5 w-3.5" /> },
];

export function DropdownMenu({
  label = "Actions",
  items = DEFAULT_ITEMS,
  className = "",
}: DropdownMenuProps) {
  const reduced = useReducedMotion();
  const [open, setOpen] = React.useState(false);
  const [hovered, setHovered] = React.useState<string | null>(null);
  const [lastPicked, setLastPicked] = React.useState<string | null>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={["relative inline-block", className].join(" ")}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="btn-secondary-readyish inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-xs font-medium text-fg transition-transform active:scale-[0.97] cursor-pointer"
      >
        <span>{lastPicked ?? label}</span>
        <ChevronDown
          className={[
            "h-3.5 w-3.5 text-fg-muted transition-transform duration-200",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onMouseLeave={() => setHovered(null)}
            className="absolute left-0 top-full z-30 mt-2 w-56 rounded-2xl bg-raised p-1.5"
            style={{ boxShadow: "var(--shadow-overlay)" }}
          >
            {items.map((item) => {
              const isHover = hovered === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onMouseEnter={() => setHovered(item.id)}
                  onClick={() => {
                    item.onSelect?.();
                    setLastPicked(item.label);
                    setOpen(false);
                  }}
                  className={[
                    "relative flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer",
                    item.danger ? "text-danger-text" : "text-fg",
                  ].join(" ")}
                >
                  {isHover && (
                    <motion.span
                      layoutId="arc-dd-hover"
                      transition={{ type: "spring", stiffness: 500, damping: 35 }}
                      className={[
                        "absolute inset-0 rounded-xl",
                        item.danger ? "bg-danger-soft" : "bg-subtle",
                      ].join(" ")}
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2">
                    <span className="opacity-75">{item.icon}</span>
                    {item.label}
                  </span>
                  {item.shortcut && (
                    <kbd className="relative z-10 font-mono text-[10.5px] text-fg-subtle">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

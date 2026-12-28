"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";

export interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  trigger?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  contained?: boolean;
  className?: string;
}

export function Dialog({
  open: controlledOpen,
  onOpenChange,
  title,
  description,
  trigger,
  children,
  footer,
  contained = false,
  className = "",
}: DialogProps) {
  const reduced = useReducedMotion();
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const open = controlledOpen ?? uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange]
  );

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <>
      {(!contained || !open) &&
        (trigger ? (
          <span onClick={() => setOpen(true)} className="inline-flex">
            {trigger}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="btn-secondary-readyish inline-flex h-9 items-center rounded-[10px] px-3.5 text-xs font-medium text-fg transition-transform active:scale-[0.97] cursor-pointer"
          >
            Open dialog
          </button>
        ))}

      <AnimatePresence>
        {open && (
          <div
            className={
              contained
                ? "relative z-20 flex w-full items-center justify-center"
                : "fixed inset-0 z-50 flex items-center justify-center p-4"
            }
          >
            {!contained && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setOpen(false)}
                className="fixed inset-0 bg-black/35 backdrop-blur-[3px]"
              />
            )}
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={{ type: "spring", stiffness: 460, damping: 32 }}
              className={[
                "relative z-10 w-full max-w-[420px] rounded-2xl bg-raised p-5 text-fg",
                className,
              ].join(" ")}
              style={{ boxShadow: "var(--shadow-overlay)" }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-semibold tracking-tight text-fg">
                    {title}
                  </h3>
                  {description && (
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                      {description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close dialog"
                  className="rounded-lg p-1 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {children && <div className="mt-4">{children}</div>}

              {footer ? (
                <div className="mt-5 flex items-center justify-end gap-2">
                  {footer}
                </div>
              ) : (
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="btn-secondary-readyish h-8 rounded-lg px-3 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="btn-primary-readyish h-8 rounded-lg px-3.5 text-xs font-medium cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

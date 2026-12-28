"use client";

import * as React from "react";

export interface BorderBeamProps {
  children: React.ReactNode;
  duration?: number;
  colorFrom?: string;
  colorTo?: string;
  className?: string;
}

export function BorderBeam({
  children,
  duration = 5,
  colorFrom = "#1e6af1",
  colorTo = "#a855f7",
  className = "",
}: BorderBeamProps) {
  return (
    <div
      className={[
        "group relative overflow-hidden rounded-2xl p-[1.5px]",
        className,
      ].join(" ")}
      style={{
        background: `conic-gradient(from var(--beam-a), transparent 0deg, transparent 250deg, ${colorFrom} 305deg, ${colorTo} 345deg, transparent 360deg)`,
        animation: `spin-beam ${duration}s linear infinite`,
      }}
    >
      <style>{`
        @keyframes spin-beam {
          from { --beam-a: 0deg; }
          to { --beam-a: 360deg; }
        }
        @media (prefers-reduced-motion: reduce) {
          .arc-beam-inner { animation: none !important; }
        }
      `}</style>
      <div className="arc-beam-inner relative h-full w-full rounded-[14.5px] bg-surface p-5 text-fg ring-1 ring-border/50">
        {children}
      </div>
    </div>
  );
}

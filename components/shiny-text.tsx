"use client";

import * as React from "react";

export interface ShinyTextProps {
  children: React.ReactNode;
  duration?: number;
  className?: string;
}

export function ShinyText({
  children,
  duration = 3.2,
  className = "",
}: ShinyTextProps) {
  return (
    <>
      <style>{`
        @keyframes arc-shiny-sweep {
          0% { background-position: 120% 50%; }
          100% { background-position: -120% 50%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .arc-shiny-text { animation: none !important; }
        }
      `}</style>
      <span
        className={[
          "arc-shiny-text inline-block bg-clip-text text-transparent",
          className,
        ].join(" ")}
        style={{
          backgroundImage:
            "linear-gradient(110deg, var(--fg-muted) 25%, var(--fg) 48%, var(--select) 52%, var(--fg-muted) 75%)",
          backgroundSize: "240% 100%",
          animation: `arc-shiny-sweep ${duration}s linear infinite`,
        }}
      >
        {children}
      </span>
    </>
  );
}

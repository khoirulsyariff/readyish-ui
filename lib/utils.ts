import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        "text-site-h1",
        "text-site-h1-sm",
        "text-site-h2",
        "text-site-h2-sm",
        "text-site-cta",
        "text-site-stat",
        "text-site-18",
        "text-site-16",
        "text-site-15",
        "text-site-14",
        "text-site-13",
        "text-site-12",
      ],
      "text-color": [
        "text-site-bg",
        "text-site-card",
        "text-site-strong",
        "text-site-label",
        "text-site-text",
        "text-site-secondary",
        "text-site-muted",
        "text-site-wordmark",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return customTwMerge(clsx(inputs));
}

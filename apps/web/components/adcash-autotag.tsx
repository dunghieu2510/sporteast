"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    aclib?: { runAutoTag: (opts: { zoneId: string }) => void };
  }
}

/**
 * next/script dedupes inline scripts by `id` for the whole browser session, so a static
 * <Script id="..."> only ever runs once across client-side navigations between match pages.
 * This re-fires runAutoTag on every mount instead.
 */
export function AdcashAutoTag({ zoneId }: { zoneId: string }) {
  useEffect(() => {
    const ready = () => typeof window.aclib?.runAutoTag === "function";
    const run = () => {
      try {
        window.aclib!.runAutoTag({ zoneId });
      } catch {
        // Third-party ad script — never let it take down the page.
      }
    };
    if (ready()) {
      run();
      return;
    }
    const id = setInterval(() => {
      if (ready()) {
        run();
        clearInterval(id);
      }
    }, 100);
    return () => clearInterval(id);
  }, [zoneId]);

  return null;
}

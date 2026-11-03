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
    if (window.aclib) {
      window.aclib.runAutoTag({ zoneId });
      return;
    }
    const id = setInterval(() => {
      if (window.aclib) {
        window.aclib.runAutoTag({ zoneId });
        clearInterval(id);
      }
    }, 100);
    return () => clearInterval(id);
  }, [zoneId]);

  return null;
}

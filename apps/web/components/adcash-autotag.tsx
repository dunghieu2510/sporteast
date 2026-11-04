"use client";

import { useEffect } from "react";
import { LOCALES } from "@/lib/i18n";

declare global {
  interface Window {
    aclib?: { runAutoTag: (opts: { zoneId: string }) => void };
  }
}

// Matches /match/... and /es/match/..., /fr/match/... etc.
const MATCH_PATH_RE = new RegExp(`^/(?:(?:${LOCALES.join("|")})/)?match/`);

/**
 * next/script dedupes inline scripts by `id` for the whole browser session, so a static
 * <Script id="..."> only ever runs once across client-side navigations between match pages.
 * This re-fires runAutoTag on every mount instead.
 *
 * Adcash's autoTag also binds a click listener on `document` that outlives this component:
 * Next.js doesn't reload the page for client-side navigation, so once a match page has been
 * visited, that listener keeps firing ads on every click anywhere else in the site. While this
 * component is mounted (i.e. only on a match page), intercept outbound clicks to non-match pages
 * and force a real browser navigation so the old document — and Adcash's listener — gets torn
 * down. Clicks to another match page are left as normal client-side navigation.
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
    let pollId: ReturnType<typeof setInterval> | undefined;
    if (ready()) {
      run();
    } else {
      pollId = setInterval(() => {
        if (ready()) {
          run();
          clearInterval(pollId);
        }
      }, 100);
    }

    const onClickCapture = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || MATCH_PATH_RE.test(url.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.href = a.href;
    };
    document.addEventListener("click", onClickCapture, true);

    return () => {
      clearInterval(pollId);
      document.removeEventListener("click", onClickCapture, true);
    };
  }, [zoneId]);

  return null;
}

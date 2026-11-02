"use client";

import { useRouter } from "next/navigation";
import { DEFAULT_LOCALE, LOCALES, localizedHref, type Locale } from "@/lib/i18n";

const LABELS: Record<Locale, string> = { en: "English", es: "Español", fr: "Français", de: "Deutsch", pt: "Português" };
const ALL_LOCALES: Locale[] = [DEFAULT_LOCALE, ...LOCALES];

/** Dropdown to switch the UI language, preserving the current page's path. */
export function LanguageSwitcher({ locale, pathname }: { locale: Locale; pathname: string }) {
  const router = useRouter();
  return (
    <select
      value={locale}
      onChange={(e) => router.push(localizedHref(e.target.value as Locale, pathname))}
      aria-label="Language"
      className="pixel-tag shrink-0 bg-night-700 px-1.5 py-0.5 text-xs font-semibold text-white"
    >
      {ALL_LOCALES.map((l) => (
        <option key={l} value={l}>
          {LABELS[l]}
        </option>
      ))}
    </select>
  );
}

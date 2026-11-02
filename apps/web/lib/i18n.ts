import en from "@/locales/en";
import es from "@/locales/es";
import fr from "@/locales/fr";
import de from "@/locales/de";
import pt from "@/locales/pt";

export const LOCALES = ["es", "fr", "de", "pt"] as const;
export const DEFAULT_LOCALE = "en" as const;
export type Locale = (typeof LOCALES)[number] | typeof DEFAULT_LOCALE;
export type Dictionary = typeof en;

export const dictionaries: Record<Locale, Dictionary> = { en, es, fr, de, pt };

/** Prefixes `path` (e.g. "/sport/nfl") for a given locale; "en" stays unprefixed. */
export const localizedHref = (locale: Locale, path: string) => (locale === DEFAULT_LOCALE ? path : `/${locale}${path}`);

/** hreflang alternates for `metadata.alternates.languages` — every locale + x-default pointing at English. */
export function languageAlternates(siteUrl: string, path: string): Record<string, string> {
  const all: Locale[] = [DEFAULT_LOCALE, ...LOCALES];
  const out: Record<string, string> = {};
  for (const l of all) out[l] = `${siteUrl}${localizedHref(l, path)}`;
  out["x-default"] = `${siteUrl}${path}`;
  return out;
}

import { headers } from "next/headers";
import { DEFAULT_LOCALE, dictionaries, type Dictionary, type Locale } from "@/lib/i18n";

/** Set by middleware.ts from the URL prefix (/es/..., /fr/...); "en" when there is none. */
export async function getLocale(): Promise<Locale> {
  const h = await headers();
  const locale = h.get("x-locale");
  return locale && locale in dictionaries ? (locale as Locale) : DEFAULT_LOCALE;
}

export async function getDictionary(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale();
  return { locale, t: dictionaries[locale] };
}

/** The current request's unprefixed path (e.g. "/sport/nfl"), set by middleware.ts. */
export async function getPathname(): Promise<string> {
  const h = await headers();
  return h.get("x-pathname") ?? "/";
}

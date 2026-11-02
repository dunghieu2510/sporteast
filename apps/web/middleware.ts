import { NextResponse, type NextRequest } from "next/server";

export const LOCALES = ["es", "fr", "de", "pt"] as const;
export const DEFAULT_LOCALE = "en" as const;
export type Locale = (typeof LOCALES)[number] | typeof DEFAULT_LOCALE;

const PREFIX_RE = new RegExp(`^/(${LOCALES.join("|")})(?=/|$)`);

/**
 * Locale-prefixed public URLs (/es/..., /fr/...) are rewritten to the same unprefixed route —
 * the locale itself travels via the x-locale header, read server-side in lib/i18n.ts. English
 * keeps its existing unprefixed URLs untouched (the site is still getting its first pages
 * indexed; moving them under /en/ now would reset that progress).
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const match = pathname.match(PREFIX_RE);
  const locale: Locale = (match?.[1] as Locale) ?? DEFAULT_LOCALE;

  if (!match) {
    const res = NextResponse.next();
    res.headers.set("x-locale", locale);
    res.headers.set("x-pathname", pathname);
    return res;
  }

  const url = req.nextUrl.clone();
  const unprefixed = pathname.slice(match[0].length) || "/";
  url.pathname = unprefixed;
  const res = NextResponse.rewrite(url);
  res.headers.set("x-locale", locale);
  res.headers.set("x-pathname", unprefixed);
  return res;
}

export const config = {
  matcher: ["/((?!api|admin|_next|.*\\..*).*)"],
};

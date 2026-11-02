import { DEFAULT_LOCALE, LOCALES, localizedHref, type Locale } from "@/lib/i18n";
import { getLocale, getPathname } from "@/lib/i18n-server";

const LABELS: Record<Locale, string> = { en: "EN", es: "ES", fr: "FR", de: "DE", pt: "PT" };
const ALL_LOCALES: Locale[] = [DEFAULT_LOCALE, ...LOCALES];

export async function LanguageSwitcher() {
  const [locale, pathname] = await Promise.all([getLocale(), getPathname()]);

  return (
    <div className="flex shrink-0 items-center gap-1">
      {ALL_LOCALES.map((l) => (
        <a
          key={l}
          href={localizedHref(l, pathname)}
          aria-current={l === locale ? "true" : undefined}
          className={`pixel-tag px-1.5 py-0.5 text-[11px] font-bold ${l === locale ? "bg-neon text-night-950" : "bg-night-700 text-white"}`}
        >
          {LABELS[l]}
        </a>
      ))}
    </div>
  );
}

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getCategory, getCategoryRedirect, getLeagues, getMatches } from "@/lib/api";
import { SITE_NAME, SITE_URL, pageTitle, socialTitle } from "@/lib/seo";
import { GameList } from "@/components/game-list";
import { MockNotice } from "@/components/mock-notice";
import { RichText } from "@/components/rich-text";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ScoreboardStrip } from "@/components/scoreboard-strip";
import { etDate } from "@/lib/format";
import { languageAlternates, localizedHref } from "@/lib/i18n";
import { getDictionary, getLocale } from "@/lib/i18n-server";
import { LanguageSwitcher } from "@/components/language-switcher";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ date?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { data: category } = await getCategory(slug);
  if (!category) return { title: "Sport not found", robots: { index: false } };
  const title = category.metaTitle ?? `${category.name} Schedule & Live Scores`;
  const description = category.metaDescription ?? category.description ?? undefined;
  const url = `/sport/${slug}`;
  const locale = await getLocale();
  return {
    title: pageTitle(title),
    description,
    alternates: { canonical: localizedHref(locale, url), languages: languageAlternates(SITE_URL, `/sport/${slug}`) },
    openGraph: { type: "website", siteName: SITE_NAME, url, title: socialTitle(title), description },
    twitter: { card: "summary_large_image", title: socialTitle(title), description },
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function SportPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { date: dateParam } = await searchParams;
  const date = dateParam && DATE_RE.test(dateParam) ? dateParam : etDate(0);
  const { data: category } = await getCategory(slug);
  if (!category) {
    const { data: redirect } = await getCategoryRedirect(slug);
    if (redirect) permanentRedirect(`/sport/${redirect.toSlug}`);
    notFound();
  }

  const [leagues, matches, { locale, t }] = await Promise.all([
    getLeagues(),
    // limit: 200 — this page filters the global list down to one sport client-side, so it needs
    // the same headroom as the homepage or a late/off-peak match can get crowded out of the default cap.
    getMatches({ status: ["SCHEDULED", "LIVE"], limit: 200 }),
    getDictionary(),
  ]);
  const isMock = leagues.source === "mock" || matches.source === "mock";

  // A category matches a league by league slug prefix or by sport slug.
  const sportMatches = (matches.data ?? []).filter(
    (m) => m.league.slug.startsWith(slug) || m.league.sport.slug === slug,
  );
  const sportLeagues = (leagues.data ?? []).filter((l) => l.slug.startsWith(slug) || l.sport.slug === slug);

  return (
    <>
      {/* Sits flush under the navbar, like ESPN's scores bar — pulled up out of <main>'s padding. */}
      <div className="-mx-4 -mt-12 mb-6 border-b-2 border-pixel-ink bg-night-900 px-4 py-2.5 sm:-mx-6 sm:px-6">
        <ScoreboardStrip categorySlug={slug} date={date} />
      </div>

      <div className="flex flex-col gap-6">
        {isMock && <MockNotice />}

        <Breadcrumbs
          items={[
            { name: "Home", href: localizedHref(locale, "/") },
            { name: category.name, href: localizedHref(locale, `/sport/${category.slug}`) },
          ]}
        />

        <header className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {category.icon && <span className="text-2xl sm:text-4xl">{category.icon}</span>}
            {/* Smaller on mobile: the long marketing heading was wrapping to 5-6 lines at text-3xl,
                pushing the game list below the fold. break-words also stops long league names overflowing. */}
            <h1 className="font-display text-xl font-bold tracking-tight break-words sm:text-3xl md:text-4xl">
              {category.heading ?? `${category.name} Schedule & Scores`}
            </h1>
          </div>
          <LanguageSwitcher locale={locale} pathname={`/sport/${slug}`} />
        </header>

        <GameList leagues={sportLeagues} matches={sportMatches} locale={locale} t={t} />

        {/* SEO copy moved below the game list — on mobile it was pushing the list below the fold. */}
        {(category.description || category.content) && (
          <section className="space-y-4 py-12">
            {category.description && <p className="text-sm text-muted">{category.description}</p>}
            {category.content && (
              <>
                {category.contentTitle && (
                  <h2 className="font-display text-2xl font-bold text-white">{category.contentTitle}</h2>
                )}
                <RichText text={category.content} />
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}

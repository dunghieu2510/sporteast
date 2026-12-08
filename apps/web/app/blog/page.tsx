import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getArticles } from "@/lib/api";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { languageAlternates, localizedHref } from "@/lib/i18n";
import { getDictionary, getLocale } from "@/lib/i18n-server";
import { formatEtDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  // Just "Blog" here — the root layout's title template already appends "· SITE_NAME".
  const title = "Blog";
  const description = `News, guides and schedules from ${SITE_NAME}.`;
  const locale = await getLocale();
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}${localizedHref(locale, "/blog")}`, languages: languageAlternates(SITE_URL, "/blog") },
    openGraph: { type: "website", siteName: SITE_NAME, url: `${SITE_URL}/blog`, title: `${title} · ${SITE_NAME}`, description },
  };
}

export default async function BlogPage() {
  const [{ data: articles }, { locale }] = await Promise.all([getArticles(), getDictionary()]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Blog</h1>
        <p className="mt-1 text-sm text-muted">News, guides and schedules from {SITE_NAME}.</p>
      </header>

      {articles?.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((a) => (
            <Link key={a.id} href={localizedHref(locale, `/blog/${a.slug}`)} className="pixel-row group flex flex-col overflow-hidden">
              {a.coverImage && (
                <div className="relative aspect-[16/9]">
                  <Image src={a.coverImage} alt={a.title} fill className="object-cover" />
                </div>
              )}
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h2 className="font-display text-base font-bold text-white group-hover:text-neon">{a.title}</h2>
                {a.excerpt && <p className="line-clamp-3 text-sm text-muted">{a.excerpt}</p>}
                {a.publishedAt && (
                  <span className="tabular mt-auto pt-2 text-xs text-white/50">{formatEtDate(a.publishedAt.slice(0, 10))}</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="px-4 py-12 text-center text-sm text-muted">No articles yet.</p>
      )}
    </div>
  );
}

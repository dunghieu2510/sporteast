import type { MetadataRoute } from "next";
import { getArticles, getCategories, getMatches, getPages } from "@/lib/api";
import { SITE_URL } from "@/lib/seo";
import { languageAlternates } from "@/lib/i18n";

// Regenerate hourly so today's matches appear and stale ones drop off.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // limit: 200 (the API max) — without it, old finished matches (ordered by startTime asc) can
  // crowd the default 50 out of today's/upcoming matches entirely.
  const [cats, pages, matches, articles] = await Promise.all([
    getCategories(),
    getPages(),
    getMatches({ status: ["SCHEDULED", "LIVE"], limit: 200 }),
    getArticles(),
  ]);
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "hourly", priority: 1, alternates: { languages: languageAlternates(SITE_URL, "/") } },
    { url: `${SITE_URL}/blog`, lastModified: now, changeFrequency: "daily", priority: 0.6, alternates: { languages: languageAlternates(SITE_URL, "/blog") } },
  ];

  for (const c of cats.data ?? []) {
    entries.push({
      url: `${SITE_URL}/sport/${c.slug}`,
      lastModified: c.updatedAt ? new Date(c.updatedAt) : now,
      changeFrequency: "daily",
      priority: 0.9,
      alternates: { languages: languageAlternates(SITE_URL, `/sport/${c.slug}`) },
    });
  }
  for (const p of pages.data ?? []) {
    if (p.slug === "home") continue; // same content as "/" — already listed above, don't duplicate
    entries.push({
      url: `${SITE_URL}/${p.slug}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
      changeFrequency: "monthly",
      priority: 0.3,
      alternates: { languages: languageAlternates(SITE_URL, `/${p.slug}`) },
    });
  }
  for (const a of articles.data ?? []) {
    entries.push({
      url: `${SITE_URL}/blog/${a.slug}`,
      lastModified: new Date(a.updatedAt),
      changeFrequency: "monthly",
      priority: 0.5,
      alternates: { languages: languageAlternates(SITE_URL, `/blog/${a.slug}`) },
    });
  }
  for (const m of matches.data ?? []) {
    entries.push({
      url: `${SITE_URL}/match/${m.slug}`,
      lastModified: now, // startTime is often in the future — not a meaningful "last modified"
      changeFrequency: "hourly",
      priority: 0.7,
      alternates: { languages: languageAlternates(SITE_URL, `/match/${m.slug}`) },
    });
  }

  return entries;
}

import type { MetadataRoute } from "next";
import { getArticles, getCategories, getMatches, getPages } from "@/lib/api";
import { SITE_URL } from "@/lib/seo";
import { languageAlternates } from "@/lib/i18n";

// Regenerate hourly so today's matches appear and stale ones drop off.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // limit: 200 (the API max) — without it, old finished matches (ordered by startTime asc) can
  // crowd the default 50 out of today's/upcoming matches entirely.
  // Recently FINISHED matches too — once a game ends it drops off every other listing (category
  // page, related-matches) for the rest of its 45-day retention, so the sitemap is the only thing
  // still pointing Google at it. Capped at 150 (most recent first) rather than the full 45-day
  // backlog: once Google has had a few days' chance to crawl it, more old entries add little.
  const [cats, pages, matches, finished, articles] = await Promise.all([
    getCategories(),
    getPages(),
    getMatches({ status: ["SCHEDULED", "LIVE"], limit: 200 }),
    getMatches({ status: ["FINISHED"], limit: 150 }),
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
  const matchEntry = (m: { slug: string }, changeFrequency: "hourly" | "weekly", priority: number) => ({
    url: `${SITE_URL}/match/${m.slug}`,
    lastModified: now, // startTime is often in the future — not a meaningful "last modified"
    changeFrequency,
    priority,
    alternates: { languages: languageAlternates(SITE_URL, `/match/${m.slug}`) },
  });
  for (const m of matches.data ?? []) entries.push(matchEntry(m, "hourly", 0.7));
  // Lower priority and changeFrequency — the page's content is now static, this is purely so
  // Google still has a path to (re)crawl it during the rest of its 45-day retention window.
  for (const m of finished.data ?? []) entries.push(matchEntry(m, "weekly", 0.5));

  return entries;
}

/**
 * Fixes the broken internal blog links flagged by the 2026-12-25 SEO audit
 * (12 dead slugs -> their live year-suffixed replacements). The 13th,
 * nba-power-rankings, is deliberately left alone: an article is planned for
 * that exact slug, so its 2 links will resolve on their own once it's
 * published — don't touch them here (see methstreams-internal-linking-strategy).
 *
 * Run from repo root so .env is loaded (DATABASE_URL there decides which DB
 * this touches — point it at the server's .env to fix production):
 *   npx dotenv -e .env -- npx tsx apps/api/scripts/fix-blog-links.ts            (dry run, no writes)
 *   npx dotenv -e .env -- npx tsx apps/api/scripts/fix-blog-links.ts --apply    (writes)
 */
import { PrismaClient } from "@arena/db";

const prisma = new PrismaClient();
const SITE = "methstreams";

// dead slug -> live slug. Each verified against the live site's own anchor
// text/title on 2026-12-26 (see FULL-AUDIT-REPORT.md "Technical SEO").
const SLUG_MAP: Record<string, string> = {
  "best-nba-streaming-sites": "best-nba-streaming-sites-2026-27-season",
  "best-ufc-streaming-sites": "best-ufc-streaming-sites-2026",
  "how-to-watch-nfl-online": "how-to-watch-nfl-games-online",
  "how-to-watch-nfl-redzone": "nfl-redzone-how-to-watch-is-it-worth-it",
  "how-to-watch-nhl": "how-to-watch-nhl-games-2026-27-season",
  "how-to-watch-nhl-in-canada": "how-to-watch-nhl-in-canada-2026-27",
  "nba-finals-live-stream": "nba-finals-live-stream-how-to-watch-2027",
  "nba-league-pass-cost": "nba-league-pass-cost-is-it-worth-it-2026-27",
  "nfl-sunday-ticket-guide": "nfl-sunday-ticket-price-2026-cost-plans-is-it-worth-it",
  "ufc-paramount-plus-cost": "ufc-on-paramount-price-plans-is-it-worth-it-in-2026",
  "watch-nfl-free": "how-to-watch-nfl-games-free-in-2026",
  "watch-sports-without-cable": "how-to-watch-sports-without-cable",
};
// Deliberately NOT in SLUG_MAP: nba-power-rankings has an article planned
// for that exact slug, so leave its 2 links as-is until it's published.

// The audit counted 33 distinct (source, target) pairs across these 12
// mapped slugs; a page repeating the same dead link in two paragraphs makes
// the real href count higher, so this is a floor, not an exact match.
const EXPECTED_MIN = 33;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fixContent(content: string): { fixed: string; count: number } {
  let fixed = content;
  let count = 0;

  for (const [dead, live] of Object.entries(SLUG_MAP)) {
    const re = new RegExp(`href="/blog/${escapeRegExp(dead)}"`, "g");
    fixed = fixed.replace(re, () => {
      count++;
      return `href="/blog/${live}"`;
    });
  }

  return { fixed, count };
}

async function main() {
  const apply = process.argv.includes("--apply");

  const articles = await prisma.article.findMany({
    where: { site: SITE, content: { contains: "/blog/" } },
    select: { id: true, slug: true, content: true },
  });

  let total = 0;
  for (const article of articles) {
    const { fixed, count } = fixContent(article.content);
    if (count === 0) continue;
    total += count;
    console.log(`${apply ? "✅ fixing" : "🔍 would fix"} ${count} link(s) in /blog/${article.slug}`);
    if (apply) {
      await prisma.article.update({ where: { id: article.id }, data: { content: fixed } });
    }
  }

  console.log(`\n${total} link(s) ${apply ? "fixed" : "would be fixed"} across ${articles.length} scanned article(s).`);
  if (total < EXPECTED_MIN) {
    console.warn(`⚠ Audit found at least ${EXPECTED_MIN} broken links — this run only matched ${total}. Re-check SLUG_MAP against the current content before trusting this run.`);
  }
  if (!apply) {
    console.log("Dry run only — re-run with --apply to write these changes.");
  }
}

main()
  .catch((e) => {
    console.error("✗", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

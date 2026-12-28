import { gameWindowMs, SITES, type MatchDetail, type MatchSummary } from "@arena/types";
import { SITE_KEY } from "./api";
import { formatKickoff } from "./format";

export const SITE_NAME = SITES.find((s) => s.key === SITE_KEY)?.name ?? "Methstreams";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

type SeoMatch = Pick<MatchSummary, "title" | "league" | "startTime">;

/** "<match> Live Streams" — same form for every game. */
export const matchSeoTitle = (m: SeoMatch) => `${m.title} Live Streams`;

/** Always contains: match name, league + "streams", and the start time. */
export function matchSeoDescription(m: SeoMatch) {
  return (
    `Watch ${m.title} live streams on ${SITE_NAME}. ` +
    `${m.league.name} streams at ${formatKickoff(m.startTime)} — free, no sign-up required.`
  );
}

export const matchSeoKeywords = (m: SeoMatch) => [
  `${m.title} live stream`,
  `${m.title} streams`,
  `${m.league.name} streams`,
  `${m.league.name} live streams`,
];

export const matchUrl = (slug: string) => `${SITE_URL}/match/${slug}`;

/** schema.org SportsEvent; every game ends 4h after it starts (6h for MMA/Boxing/NFL). */
export function matchJsonLd(m: MatchDetail) {
  const start = new Date(m.startTime);
  const end = new Date(start.getTime() + gameWindowMs(m));
  const venue = m.details?.info.venue;
  const teamLd = (t: { name: string }) => ({ "@type": "SportsTeam", name: t.name, sport: m.league.sport.name });

  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: m.title,
    description: matchSeoDescription(m),
    url: matchUrl(m.slug),
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    eventStatus:
      m.status === "POSTPONED" ? "https://schema.org/EventPostponed" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    sport: m.league.sport.name,
    location: {
      "@type": "Place",
      name: venue?.name ?? m.venue ?? m.league.name,
      ...((venue?.city || venue?.state) && {
        address: {
          "@type": "PostalAddress",
          ...(venue.city && { addressLocality: venue.city }),
          ...(venue.state && { addressRegion: venue.state }),
        },
      }),
    },
    ...(m.homeTeam && { homeTeam: teamLd(m.homeTeam) }),
    ...(m.awayTeam && { awayTeam: teamLd(m.awayTeam) }),
    ...(m.homeTeam && m.awayTeam && { competitor: [teamLd(m.homeTeam), teamLd(m.awayTeam)] }),
    organizer: { "@type": "Organization", name: m.league.name },
    isAccessibleForFree: true,
    keywords: matchSeoKeywords(m).join(", "),
    image: `${matchUrl(m.slug)}/opengraph-image`,
  };
}

/** Site-wide WebSite + Organization schema, rendered once in the root layout. */
export function siteJsonLd() {
  return [
    { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: `Watch free live NFL, NBA, NHL, MLB and MMA streams on ${SITE_NAME} — no sign-up, no subscription, just click and watch.`,
      logo: organizationLogo(),
      // Registered business address — methstreams only; the other two brands have none on file.
      ...(SITE_KEY === "methstreams" && {
        address: {
          "@type": "PostalAddress",
          streetAddress: "2818 Ersel Street",
          addressLocality: "Plano",
          addressRegion: "TX",
          postalCode: "75024",
          addressCountry: "US",
        },
      }),
    },
  ];
}

const organizationLogo = () => ({ "@type": "ImageObject", url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 });

/** Safe to embed in <script>: prevents "</script>" breakouts. */
export const jsonLdString = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

export const articleUrl = (slug: string) => `${SITE_URL}/blog/${slug}`;

// CMS titles often already name the brand, so don't append it a second time.
const hasBrand = (title: string) => title.toLowerCase().includes(SITE_NAME.toLowerCase());
export const pageTitle = (title: string) => (hasBrand(title) ? { absolute: title } : title);
export const socialTitle = (title: string) => (hasBrand(title) ? title : `${title} · ${SITE_NAME}`);

export function articleJsonLd(a: { title: string; excerpt: string | null; coverImage: string | null; slug: string; publishedAt: string | null; updatedAt: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: a.title,
    description: a.excerpt ?? undefined,
    image: a.coverImage ?? undefined,
    url: articleUrl(a.slug),
    datePublished: a.publishedAt ?? a.updatedAt,
    dateModified: a.updatedAt,
    author: { "@type": "Person", name: SITE_NAME, url: `${SITE_URL}/about` },
    publisher: { "@type": "Organization", name: SITE_NAME, logo: organizationLogo() },
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl(a.slug) },
  };
}

/** Admin-written article nodes get the same author and dates the page shows. */
export function withByline(node: unknown, byline: Pick<ReturnType<typeof articleJsonLd>, "author" | "datePublished" | "dateModified">): unknown {
  if (Array.isArray(node)) return node.map((n) => withByline(n, byline));
  if (!node || typeof node !== "object") return node;
  const o = node as Record<string, unknown>;
  if (o["@graph"]) return { ...o, "@graph": withByline(o["@graph"], byline) };
  return /^(BlogPosting|Article|NewsArticle)$/.test(String(o["@type"])) ? { ...o, ...byline } : o;
}

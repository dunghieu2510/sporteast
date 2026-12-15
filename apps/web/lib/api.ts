import {
  DEFAULT_SITE,
  type ArticleContent,
  type CategoryContent,
  type LeagueSummary,
  type MatchDetail,
  type MatchStatus,
  type MatchSummary,
  type PageContent,
  type SiteSettings,
} from "@arena/types";
import { mockLeagues, mockMatchDetail, mockMatches } from "./mock";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
/** Which site's content (categories/pages/settings) this deployed instance serves. Matches are shared, unaffected. */
export const SITE_KEY = process.env.SITE_KEY ?? DEFAULT_SITE;

/**
 * Gọi API; nếu API/DB chưa chạy thì dùng dữ liệu mẫu để vẫn phát triển giao diện được.
 * Trả về `source` để UI hiển thị thông báo "demo data".
 */
async function request<T>(path: string, fallback: () => T | null): Promise<{ data: T | null; source: "api" | "mock" }> {
  try {
    const res = await fetch(`${API_URL}/api${path}`, {
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(8000), // the shared API also serves cron jobs (ESPN/Discord/trend48) — give it room before falling back to demo data
    });
    if (res.status === 404) return { data: null, source: "api" };
    if (!res.ok) throw new Error(`API ${res.status}`);
    return { data: (await res.json()) as T, source: "api" };
  } catch {
    return { data: fallback(), source: "mock" };
  }
}

export function getLeagues() {
  return request<LeagueSummary[]>("/leagues", mockLeagues);
}

export function getMatches(opts: { status?: MatchStatus | MatchStatus[]; date?: string; limit?: number } = {}) {
  const { status, date, limit } = opts;
  const statuses = status ? (Array.isArray(status) ? status : [status]) : undefined;
  const qs = new URLSearchParams();
  if (statuses) qs.set("status", statuses.join(","));
  if (date) qs.set("date", date);
  if (limit) qs.set("limit", String(limit));
  const q = qs.toString();
  return request<MatchSummary[]>(`/matches${q ? `?${q}` : ""}`, () =>
    statuses ? mockMatches().filter((m) => statuses.includes(m.status)) : mockMatches(),
  );
}

const fallbackCategory = (slug: string, name: string, icon: string): CategoryContent => ({
  id: slug, slug, name, icon, sortOrder: 0, active: true,
  heading: null, description: null, contentTitle: null, content: null, metaTitle: null, metaDescription: null,
});
const FALLBACK_CATEGORIES: CategoryContent[] = [
  fallbackCategory("nfl", "NFL", "🏈"),
  fallbackCategory("ncaaf", "NCAAF", "🏈"),
  fallbackCategory("mlb", "MLB", "⚾"),
  fallbackCategory("nba-streams", "NBA", "🏀"),
  fallbackCategory("soccer", "Soccer", "⚽"),
  fallbackCategory("wnba", "WNBA", "🏀"),
  fallbackCategory("nhl", "NHL", "🏒"),
];

export function getCategories() {
  return request<CategoryContent[]>(`/categories?site=${SITE_KEY}`, () => FALLBACK_CATEGORIES);
}

export function getCategory(slug: string) {
  return request<CategoryContent>(`/categories/${encodeURIComponent(slug)}?site=${SITE_KEY}`, () =>
    FALLBACK_CATEGORIES.find((c) => c.slug === slug) ?? null,
  );
}

export function getCategoryRedirect(slug: string) {
  return request<{ toSlug: string }>(`/categories/${encodeURIComponent(slug)}/redirect?site=${SITE_KEY}`, () => null);
}

export function getPages() {
  return request<PageContent[]>(`/pages?site=${SITE_KEY}`, () => []);
}

const DEFAULT_SETTINGS: SiteSettings = { logoTextMain: "SPORT", logoTextAccent: "EAST" };

export function getSettings() {
  return request<SiteSettings>(`/settings?site=${SITE_KEY}`, () => DEFAULT_SETTINGS);
}

export function getPage(slug: string) {
  return request<PageContent>(`/pages/${encodeURIComponent(slug)}?site=${SITE_KEY}`, () => null);
}

export function getMatch(slug: string) {
  return request<MatchDetail>(`/matches/${encodeURIComponent(slug)}`, () => mockMatchDetail(slug));
}

export function getMatchRedirect(slug: string) {
  return request<{ toPath: string }>(`/matches/${encodeURIComponent(slug)}/redirect`, () => null);
}

const withAbsoluteCover = (a: ArticleContent): ArticleContent => ({
  ...a,
  coverImage: a.coverImage ? `${API_URL}${a.coverImage}` : null,
});

export async function getArticles() {
  const res = await request<ArticleContent[]>(`/articles?site=${SITE_KEY}`, () => []);
  return { ...res, data: res.data?.map(withAbsoluteCover) ?? null };
}

export async function getArticle(slug: string) {
  const res = await request<ArticleContent>(`/articles/${encodeURIComponent(slug)}?site=${SITE_KEY}`, () => null);
  return { ...res, data: res.data ? withAbsoluteCover(res.data) : null };
}

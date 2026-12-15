import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus, Prisma } from "@arena/db";
import type { FightCardBout, MatchDetails } from "@arena/types";
import { PrismaService } from "../prisma/prisma.service";
import { IndexNowService } from "../indexnow/indexnow.service";

const ESPN_MMA_API = "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard";
// Separate from espn.service.ts's "espn:" prefix on purpose: that file's cleanup() and
// force-finish sweep only know about its own LEAGUES loop, and would otherwise delete or
// prematurely finish these cards (sparse schedule, long-running events) as collateral damage.
const ID_PREFIX = "espn-mma:";
const LEAGUE_SLUG = "ufc";
const LEAGUE_NAME = "UFC";
const SPORT_SLUG = "mma";
const SPORT_NAME = "MMA";
const TZ = "America/New_York";
// Fight cards are announced months ahead and happen only ~1-3x/week — unlike the daily team
// sports, syncing just "today" would never show anything upcoming. Pull a wide forward window
// every cycle instead.
const FORWARD_DAYS = 90;

const etDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** ESPN lists prelims first and the main event last — reverse so the main event leads. */
const boutsFrom = (ev: any): FightCardBout[] =>
  (ev.competitions ?? [])
    .map((c: any): FightCardBout | null => {
      const names = (c.competitors ?? []).map((x: any) => x.athlete?.displayName).filter(Boolean);
      if (names.length !== 2) return null;
      const abbr: string | null = c.type?.abbreviation ?? null;
      return { weightClass: abbr ? abbr.replace(/^W /, "Women's ") : null, fighters: [names[0], names[1]] };
    })
    .filter((b: FightCardBout | null): b is FightCardBout => b !== null)
    .reverse();
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Auto-syncs UFC fight cards from ESPN's MMA scoreboard API — one Match per event/card (no
 * home/away teams, matching how MMA matches are already added by hand), not one per individual
 * bout. A card's status is the real aggregate of its bouts' own ESPN status (any "in" → LIVE,
 * all "post" → FINISHED), which is more accurate than any elapsed-hours guess.
 */
@Injectable()
export class EspnMmaService {
  private readonly logger = new Logger(EspnMmaService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly indexNow: IndexNowService,
  ) {}

  @Cron("0 0 */2 * *")
  async sync(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const events = await this.fetchEvents();
      const league = await this.findOrCreateLeague();

      const seen = new Set<string>();
      const newPaths: string[] = [];
      for (const ev of events) {
        try {
          const res = await this.saveEvent(league.id, ev);
          if (!res) continue;
          seen.add(res.externalId);
          if (res.created) newPaths.push(`/match/${res.slug}`);
        } catch (err: any) {
          this.logger.warn(`Skip event ${ev?.id}: ${err?.message ?? err}`);
        }
      }

      const removed = await this.cleanup(seen);
      if (newPaths.length || removed) this.indexNow.submit([...newPaths, "/"]);
      this.logger.log(`ESPN MMA: ${seen.size} cards synced, ${removed} removed`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    } finally {
      this.running = false;
    }
  }

  private async fetchEvents(): Promise<any[]> {
    const from = etDay(new Date()).replace(/-/g, "");
    const to = etDay(new Date(Date.now() + FORWARD_DAYS * 86_400_000)).replace(/-/g, "");
    const res = await fetch(`${ESPN_MMA_API}?dates=${from}-${to}&limit=100`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { events?: any[] };
    return json.events ?? [];
  }

  private async findOrCreateLeague() {
    const existing = await this.prisma.league.findUnique({ where: { slug: LEAGUE_SLUG } });
    if (existing) return existing;
    const byName = await this.prisma.league.findFirst({ where: { name: LEAGUE_NAME } });
    if (byName) return byName;

    const sport = await this.prisma.sport.upsert({
      where: { slug: SPORT_SLUG },
      update: {},
      create: { slug: SPORT_SLUG, name: SPORT_NAME, icon: "🥊" },
    });
    return this.prisma.league.create({
      data: { sportId: sport.id, slug: LEAGUE_SLUG, name: LEAGUE_NAME, shortName: LEAGUE_NAME, color: "#ef4444", icon: "🥊" },
    });
  }

  /** Whole-card status from the real state of each bout — not a time guess. */
  private cardStatus(ev: any): MatchStatus {
    const states: string[] = (ev.competitions ?? []).map((c: any) => c.status?.type?.state ?? "pre");
    if (states.some((s) => s === "in")) return MatchStatus.LIVE;
    if (states.length && states.every((s) => s === "post")) return MatchStatus.FINISHED;
    return MatchStatus.SCHEDULED;
  }

  private async saveEvent(leagueId: string, ev: any): Promise<{ externalId: string; slug: string; created: boolean } | null> {
    const startTime = new Date(ev.date);
    if (isNaN(startTime.getTime())) return null;

    const externalId = `${ID_PREFIX}${ev.id}`;
    const status = this.cardStatus(ev);
    const venue = ev.competitions?.[0]?.venue;
    const venueName = venue ? [venue.fullName, venue.address?.city].filter(Boolean).join(", ") : null;
    // Scoreboard already carries city/state for the venue, and every bout's fighters/weight class
    // — no separate /summary fetch needed here.
    const bouts = boutsFrom(ev);
    const details: MatchDetails | undefined =
      venue?.fullName || bouts.length
        ? {
            fetchedAt: new Date().toISOString(),
            info: {
              venue: venue?.fullName
                ? { name: venue.fullName, city: venue.address?.city ?? null, state: venue.address?.state ?? null, image: null }
                : null,
              attendance: null,
              officials: [],
              broadcasts: [],
            },
            lastFive: { home: [], away: [] },
            bouts,
          }
        : undefined;

    const existing = await this.prisma.match.findUnique({ where: { externalId }, select: { slug: true } });
    const slug = existing?.slug ?? `${slugify(ev.name) || "ufc-card"}-${ev.id}`;
    const data = {
      title: String(ev.name),
      leagueId,
      startTime,
      status,
      venue: venueName,
      ...(details && { details: details as unknown as Prisma.InputJsonValue }),
    };

    if (existing) {
      await this.prisma.match.update({ where: { externalId }, data });
    } else {
      await this.prisma.match.create({ data: { slug, externalId, ...data } });
    }
    return { externalId, slug, created: !existing };
  }

  /** Removes cards ESPN no longer lists (canceled) and anything whose fight night was 45+ days ago. */
  private async cleanup(seen: Set<string>): Promise<number> {
    // 45 days, not 2 — a card page needs to survive long enough for Google to actually crawl,
    // index and rank it before it's gone (see espn.service.ts's cleanup() for the same fix).
    const cutoff = etDay(new Date(Date.now() - 45 * 86_400_000));
    const rows = await this.prisma.match.findMany({
      where: { externalId: { startsWith: ID_PREFIX } },
      select: { id: true, slug: true, externalId: true, startTime: true, status: true },
    });
    const stale = rows.filter((m) => etDay(m.startTime) < cutoff || (m.status === MatchStatus.SCHEDULED && !seen.has(m.externalId!)));
    if (stale.length) {
      await this.prisma.matchRedirect.createMany({
        data: stale.map((m) => ({ fromSlug: m.slug, toPath: `/sport/${SPORT_SLUG}` })),
        skipDuplicates: true,
      });
      await this.prisma.match.deleteMany({ where: { id: { in: stale.map((m) => m.id) } } });
    }
    return stale.length;
  }
}

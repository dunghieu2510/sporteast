import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus, Prisma } from "@arena/db";
import { EXTENDED_GAME_WINDOW_MS } from "@arena/types";
import type { FightCardBout, MatchDetails } from "@arena/types";
import { PrismaService } from "../prisma/prisma.service";
import { IndexNowService } from "../indexnow/indexnow.service";
import { parseBoxingScheduleHtml, type ParsedBoxingEvent } from "./boxingscene-parser";

const SCHEDULE_URL = "https://www.boxingscene.com/schedule";
const ID_PREFIX = "boxingscene:";
const LEAGUE_SLUG = "boxing";
const LEAGUE_NAME = "Boxing";
const SPORT_SLUG = "boxing";
const SPORT_NAME = "Boxing";
// The schedule page gives a date but no time of day — 8pm ET covers most US pay-per-view cards.
const DEFAULT_START_HOUR_ET = "20:00:00-05:00";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Auto-syncs boxing fight nights from boxingscene.com/schedule — no official API exists for this
 * (box.live, the first source considered, sits behind a Cloudflare human-verification challenge
 * that can't be automated). One Match per event/card (no home/away teams, same as MMA), with every
 * listed bout in `details.bouts`. Unlike espn-mma.service.ts, the source gives no live/finished
 * signal, so this service also force-finishes its own cards by elapsed time — scoped to its own
 * externalId prefix so admin-entered manual boxing matches (which the generic ESPN time-sweep in
 * espn.service.ts already deliberately leaves alone) are never touched by it.
 */
@Injectable()
export class BoxingService {
  private readonly logger = new Logger(BoxingService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly indexNow: IndexNowService,
  ) {}

  @Cron("0 6 * * *")
  async sync(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const html = await this.fetchSchedule();
      const parsedEvents = parseBoxingScheduleHtml(html);
      if (!parsedEvents.length) {
        this.logger.warn("No boxing events parsed from schedule page");
        return;
      }
      const league = await this.findOrCreateLeague();

      const seen = new Set<string>();
      const newPaths: string[] = [];
      for (const ev of parsedEvents) {
        try {
          const res = await this.saveEvent(league.id, ev);
          if (!res) continue;
          seen.add(res.externalId);
          if (res.created) newPaths.push(`/match/${res.slug}`);
        } catch (err: any) {
          this.logger.warn(`Skip event ${ev.eventId}: ${err?.message ?? err}`);
        }
      }

      const finished = await this.finishOverdue();
      const removed = await this.cleanup(seen);
      if (newPaths.length || removed) this.indexNow.submit([...newPaths, "/"]);
      this.logger.log(`BoxingScene: ${seen.size} cards synced, ${finished} finished, ${removed} removed`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    } finally {
      this.running = false;
    }
  }

  private async fetchSchedule(): Promise<string> {
    const res = await fetch(SCHEDULE_URL, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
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
      data: { sportId: sport.id, slug: LEAGUE_SLUG, name: LEAGUE_NAME, shortName: LEAGUE_NAME, color: "#dc2626", icon: "🥊" },
    });
  }

  private async saveEvent(leagueId: string, ev: ParsedBoxingEvent): Promise<{ externalId: string; slug: string; created: boolean } | null> {
    if (!ev.date) return null;
    const startTime = new Date(`${ev.date}T${DEFAULT_START_HOUR_ET}`);
    if (isNaN(startTime.getTime())) return null;

    const externalId = `${ID_PREFIX}${ev.eventId}`;
    const bouts: FightCardBout[] = ev.fights.map((f) => ({ weightClass: f.belt, fighters: [f.fighter1, f.fighter2] }));
    const details: MatchDetails = {
      fetchedAt: new Date().toISOString(),
      info: {
        venue: ev.venueName ? { name: ev.venueName, city: ev.venueRegion, state: null, image: null } : null,
        attendance: null,
        officials: [],
        broadcasts: [],
      },
      lastFive: { home: [], away: [] },
      bouts,
    };

    const existing = await this.prisma.match.findUnique({ where: { externalId }, select: { slug: true, status: true } });
    if (existing?.status === MatchStatus.FINISHED) return null; // a stale schedule row shouldn't resurrect a finished card

    const slug = existing?.slug ?? `${slugify(ev.name) || "boxing-card"}-${ev.eventId}`;
    const data = {
      title: ev.name,
      leagueId,
      startTime,
      venue: [ev.venueName, ev.venueRegion].filter(Boolean).join(", ") || null,
      details: details as unknown as Prisma.InputJsonValue,
    };

    if (existing) {
      await this.prisma.match.update({ where: { externalId }, data });
    } else {
      await this.prisma.match.create({ data: { slug, externalId, status: MatchStatus.SCHEDULED, ...data } });
    }
    return { externalId, slug, created: !existing };
  }

  /** The source page has no live/finished signal, so finish overdue cards by elapsed time ourselves. */
  private async finishOverdue(): Promise<number> {
    const { count } = await this.prisma.match.updateMany({
      where: {
        externalId: { startsWith: ID_PREFIX },
        status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE] },
        startTime: { lte: new Date(Date.now() - EXTENDED_GAME_WINDOW_MS) },
      },
      data: { status: MatchStatus.FINISHED },
    });
    return count;
  }

  /** Removes cards no longer on the schedule page and anything whose fight night was 45+ days ago. */
  private async cleanup(seen: Set<string>): Promise<number> {
    const cutoff = new Date(Date.now() - 45 * 86_400_000);
    const rows = await this.prisma.match.findMany({
      where: { externalId: { startsWith: ID_PREFIX } },
      select: { id: true, slug: true, externalId: true, startTime: true, status: true },
    });
    const stale = rows.filter((m) => m.startTime < cutoff || (m.status === MatchStatus.SCHEDULED && !seen.has(m.externalId!)));
    if (!stale.length) return 0;
    await this.prisma.matchRedirect.createMany({
      data: stale.map((m) => ({ fromSlug: m.slug, toPath: `/sport/${SPORT_SLUG}` })),
      skipDuplicates: true,
    });
    await this.prisma.match.deleteMany({ where: { id: { in: stale.map((m) => m.id) } } });
    return stale.length;
  }
}

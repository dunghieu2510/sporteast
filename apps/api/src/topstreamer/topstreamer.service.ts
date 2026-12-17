import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus } from "@arena/db";
import { PrismaService } from "../prisma/prisma.service";

const FEEDS: Record<string, string> = {
  "nba-streams": "https://topstreamer.site/embed/nba",
  nfl: "https://topstreamer.site/embed/nfl",
};
const TITLE = "Main";
const SORT_ORDER = 0;

interface TopstreamerEvent {
  gameurl: string;
  /** "Away @ Home" — whole-channel streams (e.g. "NFL Redzone") have no "@" and are skipped. */
  title: string;
}

interface SyncMatch {
  id: string;
  awayTeam: { name: string } | null;
  homeTeam: { name: string } | null;
}

/** Topstreamer names teams by nickname only (last word of the full name, e.g. "San Antonio
 * Spurs" -> "Spurs") — confirmed against every live NBA/NFL game in its current feed. */
const nickname = (name: string) => name.trim().split(" ").pop()!;

/**
 * Auto-attaches a topstreamer.site stream embed as "Main" for NBA/NFL, matched by
 * "AwayNickname @ HomeNickname" title against topstreamer's own per-league feed. The existing-row
 * lookup is scoped by URL domain rather than title, so it keeps updating the same row in place
 * (self-healing a stale "Link 1" row left from before topstreamer owned "Main" again) rather than
 * creating a second one, in case topstreamer rotates a match's embed URL.
 *
 * shortcut: nickname-pair match only, no date check — same tradeoff as Trend48Service; two
 * same-nickname teams scheduled the same day would collide, but that doesn't happen in
 * practice (no league replays a fixture same-day).
 */
@Injectable()
export class TopstreamerService {
  private readonly logger = new Logger(TopstreamerService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("*/10 * * * *")
  async sync(): Promise<void> {
    try {
      let added = 0;
      for (const [leagueSlug, feedUrl] of Object.entries(FEEDS)) {
        const links = await this.fetchLinks(feedUrl);
        if (!links.size) continue;

        const matches = (await this.prisma.match.findMany({
          where: { status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE] }, league: { slug: leagueSlug } },
          select: { id: true, awayTeam: { select: { name: true } }, homeTeam: { select: { name: true } } },
        })) as SyncMatch[];

        for (const m of matches) {
          if (!m.awayTeam || !m.homeTeam) continue;
          const url = links.get(`${nickname(m.awayTeam.name)} @ ${nickname(m.homeTeam.name)}`);
          if (url && (await this.attachEmbed(m.id, url))) added++;
        }
      }
      if (added) this.logger.log(`Updated ${added} topstreamer embed(s)`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    }
  }

  private async attachEmbed(matchId: string, url: string): Promise<boolean> {
    const existing = await this.prisma.matchEmbed.findFirst({ where: { matchId, url: { contains: "topstreamer.site" } } });
    if (existing?.url === url && existing.title === TITLE && existing.sortOrder === SORT_ORDER) return false;
    if (existing) {
      await this.prisma.matchEmbed.update({ where: { id: existing.id }, data: { title: TITLE, url, sortOrder: SORT_ORDER } });
    } else {
      await this.prisma.matchEmbed.create({ data: { matchId, title: TITLE, url, sortOrder: SORT_ORDER } });
    }
    return true;
  }

  private async fetchLinks(feedUrl: string): Promise<Map<string, string>> {
    try {
      const res = await fetch(feedUrl, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const events = (await res.json()) as TopstreamerEvent[];
      return new Map(events.filter((e) => e.title.includes(" @ ")).map((e) => [e.title, e.gameurl]));
    } catch (err: any) {
      this.logger.warn(`topstreamer.site fetch failed (${feedUrl}): ${err?.message ?? err}`);
      return new Map();
    }
  }
}

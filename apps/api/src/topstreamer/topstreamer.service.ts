import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus } from "@arena/db";
import { PrismaService } from "../prisma/prisma.service";

const TOPSTREAMER_LEAGUE: Record<string, string> = { nfl: "nfl", "nba-streams": "nba" };
const SORT_ORDER = 0; // the recommended default stream, shown first

interface TopstreamerEvent {
  gameurl: string;
  title: string;
}

interface SyncMatch {
  id: string;
  league: { slug: string };
  awayTeam: { name: string } | null;
  homeTeam: { name: string } | null;
}

/** "Atlanta Falcons" → "Falcons". shortcut: last word only, so a multi-word nickname (e.g. NBA's
 * "Trail Blazers") won't match if topstreamer ever lists one that way — upgrade to a pinned
 * alias table if real misses show up, same as taifood's team codes below. */
const nickname = (fullName: string) => fullName.trim().split(/\s+/).pop()!;

/**
 * Auto-attaches a topstreamer.site stream as the "Main" embed for NBA/NFL matches — replaces
 * trend48.st's old Main/Link 1 for these two leagues, whose embed page shows a fake
 * "needs permission" error when iframed. Matched by "AwayNickname @ HomeNickname" title, since
 * topstreamer's API gives team nicknames, not full names.
 */
@Injectable()
export class TopstreamerService {
  private readonly logger = new Logger(TopstreamerService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("*/10 * * * *")
  async sync(): Promise<void> {
    try {
      const links = await this.fetchLinks();
      if (!links.size) return;

      const matches = (await this.prisma.match.findMany({
        where: {
          status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE] },
          league: { slug: { in: Object.keys(TOPSTREAMER_LEAGUE) } },
        },
        select: {
          id: true,
          league: { select: { slug: true } },
          awayTeam: { select: { name: true } },
          homeTeam: { select: { name: true } },
        },
      })) as SyncMatch[];

      let added = 0;
      for (const m of matches) {
        if (!m.awayTeam || !m.homeTeam) continue;
        const url = links.get(`${nickname(m.awayTeam.name)} @ ${nickname(m.homeTeam.name)}`);
        if (url && (await this.attachEmbed(m.id, url))) added++;
      }
      if (added) this.logger.log(`Added ${added} embed(s)`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    }
  }

  /** "AwayNick @ HomeNick" → gameurl, for nba + nfl only. */
  private async fetchLinks(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const sport of Object.values(TOPSTREAMER_LEAGUE)) {
      try {
        const res = await fetch(`https://topstreamer.site/embed/${sport}`, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const events = (await res.json()) as TopstreamerEvent[];
        for (const e of events) {
          if (e.title?.includes(" @ ")) out.set(e.title, e.gameurl);
        }
      } catch (err: any) {
        this.logger.warn(`topstreamer.site/${sport} fetch failed: ${err?.message ?? err}`);
      }
    }
    return out;
  }

  /** Creates the "Main" embed if it doesn't already exist; returns whether it created one. */
  private async attachEmbed(matchId: string, url: string): Promise<boolean> {
    const exists = await this.prisma.matchEmbed.findFirst({ where: { matchId, url }, select: { id: true } });
    if (exists) return false;
    await this.prisma.matchEmbed.create({ data: { matchId, title: "Main", url, sortOrder: SORT_ORDER } });
    return true;
  }
}

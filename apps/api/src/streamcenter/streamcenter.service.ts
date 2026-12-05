import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus } from "@arena/db";
import { PrismaService } from "../prisma/prisma.service";

const BASE = "https://streamcenter.st";
/** Only these categories can map to our 5 target leagues — soccer/mma/racing are skipped outright. */
const RELEVANT_CATEGORIES = new Set(["football", "basketball", "hockey", "baseball"]);
const TARGET_LEAGUE_SLUGS = ["nfl", "ncaaf", "nba-streams", "nhl", "mlb"];
const TITLE = "Link 6"; // additive alongside flyembed's "Main" — see FlyembedService
const SORT_ORDER = 20; // after every existing numbered link in any league

interface StreamcenterMatch {
  id: string;
  category: string;
  sources: { source: string; id: string }[];
}

interface StreamcenterStream {
  embedUrl: string;
}

/**
 * Auto-attaches a streamcenter.st stream (embed domain streamec.st) as an extra "Link 6" source
 * for NBA/NHL/MLB/NCAAF/NFL, alongside flyembed's "Main" — added per request, not a replacement.
 * streamcenter's match id embeds the ESPN event id as its trailing number (e.g.
 * "event-espn-league-football-college-football-401858318" → 401858318), the exact id our own
 * ESPN sync stores in Match.externalId, so this looks that number up directly instead of parsing
 * the id's league segment. Updates the "Link 6" row in place rather than creating a second one,
 * in case streamcenter ever rotates a match's embed URL.
 */
@Injectable()
export class StreamcenterService {
  private readonly logger = new Logger(StreamcenterService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("*/10 * * * *")
  async sync(): Promise<void> {
    try {
      const events = await this.fetchMatches();
      let changed = 0;
      for (const e of events) {
        if (!RELEVANT_CATEGORIES.has(e.category)) continue;
        const espnId = e.id.match(/-(\d+)$/)?.[1];
        const group = e.sources.find((s) => s.source === "iframe");
        if (!espnId || !group) continue;

        const match = await this.prisma.match.findFirst({
          where: {
            externalId: { startsWith: "espn:", endsWith: `:${espnId}` },
            league: { slug: { in: TARGET_LEAGUE_SLUGS } },
            status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE] },
          },
          select: { id: true },
        });
        if (!match) continue;

        const url = await this.resolveStream(group.source, group.id);
        if (url && (await this.attachEmbed(match.id, url))) changed++;
      }
      if (changed) this.logger.log(`Updated ${changed} Link 6 embed(s)`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    }
  }

  private async fetchMatches(): Promise<StreamcenterMatch[]> {
    try {
      const res = await fetch(`${BASE}/api/matches/all`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as StreamcenterMatch[];
    } catch (err: any) {
      this.logger.warn(`streamcenter.st matches fetch failed: ${err?.message ?? err}`);
      return [];
    }
  }

  private async resolveStream(source: string, matchId: string): Promise<string | null> {
    try {
      const res = await fetch(`${BASE}/api/stream/${encodeURIComponent(source)}/${encodeURIComponent(matchId)}`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const streams = (await res.json()) as StreamcenterStream[];
      return streams[0]?.embedUrl ?? null;
    } catch (err: any) {
      this.logger.warn(`streamcenter.st stream resolve failed (${matchId}): ${err?.message ?? err}`);
      return null;
    }
  }

  /** Creates the "Link 6" embed, or updates it in place if one already exists. */
  private async attachEmbed(matchId: string, url: string): Promise<boolean> {
    const existing = await this.prisma.matchEmbed.findFirst({ where: { matchId, title: TITLE } });
    if (existing?.url === url) return false;
    if (existing) {
      await this.prisma.matchEmbed.update({ where: { id: existing.id }, data: { url } });
    } else {
      await this.prisma.matchEmbed.create({ data: { matchId, title: TITLE, url, sortOrder: SORT_ORDER } });
    }
    return true;
  }
}

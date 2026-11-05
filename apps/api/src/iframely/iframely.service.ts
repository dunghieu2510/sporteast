import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus } from "@arena/db";
import { PrismaService } from "../prisma/prisma.service";

const IFRAMELY_API = "https://iframely.lol/api/schedule";

/** iframely category name → our league slug. */
const CATEGORY_TO_SLUG: Record<string, string> = { nba: "nba-streams", nfl: "nfl", nhl: "nhl", cfb: "ncaaf" };

/** Label per league: continues the existing trend48/taifood numbering (NBA already has
 * Main/Link 1/Link 2/Link 4), or "Main" for a league that has no other source yet (NCAAF). */
const LABEL: Record<string, string> = { "nba-streams": "Link 5", nhl: "Link 3", nfl: "Link 3", ncaaf: "Main" };
/** Sort after all existing sources so NBA/NHL/NFL's default stream stays unchanged; NCAAF has
 * nothing else, so it's first regardless. */
const SORT_ORDER: Record<string, number> = { "nba-streams": 10, nhl: 10, nfl: 10, ncaaf: 0 };

interface IframelyMatch {
  match_id: string;
  category: string;
  iframeUrl: string;
}

interface IframelyCategory {
  category_name: string;
  schedule: IframelyMatch[];
}

/**
 * Auto-attaches an iframely.lol stream embed to each NBA/NHL/NFL/NCAAF match. iframely's
 * match_id is "espn-<espn event id>" — the exact same ESPN event id our own ESPN sync stores in
 * Match.externalId ("espn:<league-slug>:<id>") — so matching is an exact id lookup, not a
 * team-name guess.
 */
@Injectable()
export class IframelyService {
  private readonly logger = new Logger(IframelyService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("*/10 * * * *")
  async sync(): Promise<void> {
    try {
      const links = await this.fetchLinks();
      if (!links.size) return;

      const matches = await this.prisma.match.findMany({
        where: {
          status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE] },
          externalId: { in: [...links.keys()] },
        },
        select: { id: true, externalId: true, league: { select: { slug: true } } },
      });

      let added = 0;
      for (const m of matches) {
        const url = links.get(m.externalId!);
        if (!url) continue;
        const slug = m.league.slug;
        if (await this.attachEmbed(m.id, LABEL[slug], url, SORT_ORDER[slug])) added++;
      }
      if (added) this.logger.log(`Added ${added} embed(s)`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    }
  }

  /** Match.externalId ("espn:<slug>:<espnId>") → iframeUrl, for nba/nfl/nhl/cfb only. */
  private async fetchLinks(): Promise<Map<string, string>> {
    try {
      const res = await fetch(IFRAMELY_API, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const categories = (await res.json()) as IframelyCategory[];
      const out = new Map<string, string>();
      for (const cat of categories) {
        const slug = CATEGORY_TO_SLUG[cat.category_name];
        if (!slug) continue;
        for (const m of cat.schedule) {
          const espnId = m.match_id.replace(/^espn-/, "");
          out.set(`espn:${slug}:${espnId}`, m.iframeUrl);
        }
      }
      return out;
    } catch (err: any) {
      this.logger.warn(`iframely.lol fetch failed: ${err?.message ?? err}`);
      return new Map();
    }
  }

  /** Creates the embed if it doesn't already exist; returns whether it created one. */
  private async attachEmbed(matchId: string, title: string, url: string, sortOrder: number): Promise<boolean> {
    const exists = await this.prisma.matchEmbed.findFirst({ where: { matchId, url }, select: { id: true } });
    if (exists) return false;
    await this.prisma.matchEmbed.create({ data: { matchId, title, url, sortOrder } });
    return true;
  }
}

import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus } from "@arena/db";
import { PrismaService } from "../prisma/prisma.service";

const FLYEMBED_API = "https://flyembed-panel.pages.dev/flyembed/matches";

/** flyembed's own league label → our league slug. */
const FLYEMBED_LEAGUE: Record<string, string> = {
  NBA: "nba-streams",
  NHL: "nhl",
  MLB: "mlb",
  NCAAF: "ncaaf",
  NFL: "nfl",
};

interface FlyembedMatch {
  id: string;
  league: string;
  iframeUrl: string;
}

/**
 * Auto-attaches a flyembed.sbs stream as the "Main" embed for NBA/NHL/MLB/NCAAF/NFL — replaces
 * whatever previously held that slot (topstreamer.site for NBA/NFL, trend48 for NHL, iframely.lol
 * for NCAAF; MLB had none). flyembed's own `id` is the same ESPN event id our ESPN sync stores in
 * Match.externalId ("espn:<league-slug>:<id>"), so matching is an exact id lookup, not a
 * team-name guess. Updates the existing "Main" row in place rather than creating a second one, so
 * it also self-heals any stale Main left over from those older sources.
 */
@Injectable()
export class FlyembedService {
  private readonly logger = new Logger(FlyembedService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("*/10 * * * *")
  async sync(): Promise<void> {
    try {
      const events = await this.fetchEvents();
      if (!events.length) return;

      let changed = 0;
      for (const e of events) {
        const slug = FLYEMBED_LEAGUE[e.league];
        if (!slug || !e.iframeUrl) continue;

        const match = await this.prisma.match.findUnique({
          where: { externalId: `espn:${slug}:${e.id}` },
          select: { id: true, status: true },
        });
        if (!match || match.status === MatchStatus.FINISHED || match.status === MatchStatus.POSTPONED) continue;

        if (await this.attachEmbed(match.id, e.iframeUrl)) changed++;
      }
      if (changed) this.logger.log(`Updated ${changed} Main embed(s)`);
    } catch (err: any) {
      this.logger.warn(`Sync failed: ${err?.message ?? err}`);
    }
  }

  private async fetchEvents(): Promise<FlyembedMatch[]> {
    try {
      const res = await fetch(FLYEMBED_API, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { matches: FlyembedMatch[] };
      return body.matches ?? [];
    } catch (err: any) {
      this.logger.warn(`flyembed-panel.pages.dev fetch failed: ${err?.message ?? err}`);
      return [];
    }
  }

  /** Creates the "Main" embed, or updates it in place if one already exists. */
  private async attachEmbed(matchId: string, url: string): Promise<boolean> {
    const existing = await this.prisma.matchEmbed.findFirst({ where: { matchId, title: "Main" } });
    if (existing?.url === url) return false;
    if (existing) {
      await this.prisma.matchEmbed.update({ where: { id: existing.id }, data: { url } });
    } else {
      await this.prisma.matchEmbed.create({ data: { matchId, title: "Main", url, sortOrder: 0 } });
    }
    return true;
  }
}

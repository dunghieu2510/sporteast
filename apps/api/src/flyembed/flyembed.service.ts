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

/** Leagues where another source now owns "Main" again (topstreamer.site for NBA/NFL, trend48 for
 * NHL/NCAAF) — flyembed.sbs drops to the last slot there instead of being replaced outright. */
const DEMOTED_SLUGS = new Set(["nba-streams", "nhl", "nfl", "ncaaf"]);
const LAST_SLOT = { title: "Link 5", sortOrder: 4 };

/**
 * Auto-attaches a flyembed.sbs stream for NBA/NHL/MLB/NCAAF/NFL. MLB has no other source
 * configured, so it's still "Main" there; NBA/NHL/NCAAF/NFL get it as the last-resort link
 * ("Link 5") instead — see TopstreamerService (NBA/NFL "Main") and Trend48Service (NHL/NCAAF
 * "Main"). flyembed's own `id` is the same ESPN event id our ESPN sync stores in Match.externalId
 * ("espn:<league-slug>:<id>"), so matching is an exact id lookup, not a team-name guess. The
 * existing-row lookup is scoped by URL domain rather than title, so it keeps updating the same row
 * in place even as its title/sortOrder changes (e.g. after this Main→Link 5 demotion).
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

        const { title, sortOrder } = DEMOTED_SLUGS.has(slug) ? LAST_SLOT : { title: "Main", sortOrder: 0 };
        if (await this.attachEmbed(match.id, e.iframeUrl, title, sortOrder)) changed++;
      }
      if (changed) this.logger.log(`Updated ${changed} embed(s)`);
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

  /** Creates the embed, or updates it (and its title/sortOrder) in place if one already exists. */
  private async attachEmbed(matchId: string, url: string, title: string, sortOrder: number): Promise<boolean> {
    const existing = await this.prisma.matchEmbed.findFirst({ where: { matchId, url: { contains: "flyembed.sbs" } } });
    if (existing?.url === url && existing.title === title && existing.sortOrder === sortOrder) return false;
    if (existing) {
      await this.prisma.matchEmbed.update({ where: { id: existing.id }, data: { title, url, sortOrder } });
    } else {
      await this.prisma.matchEmbed.create({ data: { matchId, title, url, sortOrder } });
    }
    return true;
  }
}

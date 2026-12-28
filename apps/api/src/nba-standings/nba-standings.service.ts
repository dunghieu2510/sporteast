import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { Prisma } from "@arena/db";
import { PrismaService } from "../prisma/prisma.service";
import { IndexNowService } from "../indexnow/indexnow.service";

const STANDINGS_API = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings";
const ARTICLE_SITE = "methstreams";
const ARTICLE_SLUG = "nba-power-rankings";
const MARKER_START = "<!-- AUTO:NBA-POWER-RANKINGS:START -->";
const MARKER_END = "<!-- AUTO:NBA-POWER-RANKINGS:END -->";
const EXPECTED_TEAMS = 30;

interface TeamRow {
  name: string;
  conference: string;
  wins: number;
  losses: number;
  record: string;
  winPercent: number;
  differential: number;
  differentialDisplay: string;
  streak: string;
  last10: string;
  gamesBehindDisplay: string;
  playoffSeed: number;
}

@Injectable()
export class NbaStandingsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(NbaStandingsService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly indexNow: IndexNowService,
  ) {}

  onApplicationBootstrap() {
    void this.sync();
  }

  @Cron("*/10 * * * *")
  async sync() {
    if (this.running) return;
    this.running = true;
    try {
      const json = await this.fetchStandings();

      const season = json.season;
      const now = Date.now();
      if (season && (now < Date.parse(season.startDate) || now > Date.parse(season.endDate))) {
        this.logger.log(`Outside NBA season window (${season.displayName}) — leaving existing content as-is`);
        return;
      }

      const teams = this.parseTeams(json);
      if (teams.length !== EXPECTED_TEAMS) {
        this.logger.warn(`Expected ${EXPECTED_TEAMS} teams, parsed ${teams.length} — ESPN response shape may have changed. Skipping this run.`);
        return;
      }

      const data = teams as unknown as Prisma.InputJsonValue;
      await this.prisma.nbaStandingsSnapshot.upsert({
        where: { id: "nba" },
        create: { id: "nba", data },
        update: { data },
      });

      const html = this.renderAutoBlock(teams);
      const applied = await this.applyToArticle(html);
      this.logger.log(applied ? `NBA standings synced, Article content current (${teams.length} teams)` : `NBA standings synced (${teams.length} teams), Article not updated — see warning above`);
    } catch (err: any) {
      this.logger.warn(`NBA standings sync failed: ${err?.message ?? err}`);
    } finally {
      this.running = false;
    }
  }

  private async fetchStandings(): Promise<any> {
    const res = await fetch(STANDINGS_API, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  private parseTeams(json: any): TeamRow[] {
    const statVal = (stats: any[], type: string) => stats.find((s) => s.type === type)?.value;
    const statDisp = (stats: any[], type: string) => stats.find((s) => s.type === type)?.displayValue;

    const rows: TeamRow[] = [];
    for (const group of json.children ?? []) {
      for (const entry of group.standings?.entries ?? []) {
        const stats = entry.stats ?? [];
        const differential = Number(statVal(stats, "differential") ?? 0);
        rows.push({
          name: entry.team?.displayName ?? "",
          conference: group.name,
          wins: Number(statVal(stats, "wins") ?? 0),
          losses: Number(statVal(stats, "losses") ?? 0),
          record: statDisp(stats, "total") ?? "",
          winPercent: Number(statVal(stats, "winpercent") ?? 0),
          differential,
          differentialDisplay: `${differential >= 0 ? "+" : ""}${differential.toFixed(1)}`,
          streak: statDisp(stats, "streak") ?? "",
          last10: statDisp(stats, "lasttengames") ?? "",
          gamesBehindDisplay: statDisp(stats, "gamesbehind") ?? "-",
          playoffSeed: Number(statVal(stats, "playoffseed") ?? 0),
        });
      }
    }
    return rows;
  }

  /** Cross-conference power rank: record first, point differential breaks ties — same methodology as the original hand-written post. */
  private powerRank(teams: TeamRow[]): TeamRow[] {
    return [...teams].sort((a, b) => b.winPercent - a.winPercent || b.differential - a.differential);
  }

  private last10Pct(t: TeamRow): number {
    const [w, l] = t.last10.split("-").map(Number);
    const total = (w ?? 0) + (l ?? 0);
    return total > 0 ? w / total : t.winPercent;
  }

  private renderAutoBlock(teams: TeamRow[]): string {
    const ranked = this.powerRank(teams);
    const dateLabel = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" }).format(new Date());

    const rows = ranked
      .map(
        (t, i) =>
          `<tr><td>${i + 1}</td><td>${t.name}</td><td>${t.record}</td><td>${t.streak}</td><td>${t.last10}</td><td>${t.record}, ${t.differentialDisplay} point differential, last 10: ${t.last10}.</td></tr>`,
      )
      .join("\n");

    const byConf = (conf: string) => teams.filter((t) => t.conference === conf).sort((a, b) => b.winPercent - a.winPercent || b.differential - a.differential);
    const conferences = [...new Set(teams.map((t) => t.conference))];
    const snapshot = conferences
      .map((conf) => {
        const list = byConf(conf);
        const leader = list[0];
        const second = list[1];
        const last = list[list.length - 1];
        return `<p>In the <strong>${conf}</strong>, ${leader.name} leads at ${leader.record}, with a ${second.gamesBehindDisplay}-game cushion over ${second.name} (${second.record}). ${last.name} trails furthest back, ${last.gamesBehindDisplay} games behind.</p>`;
      })
      .join("\n");

    const ties = conferences
      .flatMap((conf) => {
        const groups = new Map<string, TeamRow[]>();
        for (const t of byConf(conf)) {
          const key = `${t.wins}-${t.losses}`;
          groups.set(key, [...(groups.get(key) ?? []), t]);
        }
        return [...groups.values()].filter((g) => g.length >= 2);
      })
      .sort((a, b) => b[0].winPercent - a[0].winPercent)
      .slice(0, 4);
    const battles = ties.length
      ? `<p>Tied in the standings right now: ${ties.map((g) => `${g.map((t) => t.name).join(" and ")} at ${g[0].record}`).join("; ")}. Any of these could flip places within a game or two.</p>`
      : "<p>No two teams are tied in the standings right now.</p>";

    const momentum = (t: TeamRow) => this.last10Pct(t) - t.winPercent;
    const top3 = ranked.slice(0, 3);
    const bottom3 = ranked.slice(-3);
    const risers = [...teams]
      .filter((t) => !top3.includes(t))
      .sort((a, b) => momentum(b) - momentum(a))
      .slice(0, 2);
    const fallers = [...teams]
      .filter((t) => !bottom3.includes(t))
      .sort((a, b) => momentum(a) - momentum(b))
      .slice(0, 2);
    const moversList = `<ul>
<li><strong>Rising:</strong> ${risers.map((t) => `${t.name} (${t.record}, last 10: ${t.last10})`).join(", ")} — both playing well above their season pace over their last 10 games.</li>
<li><strong>Falling:</strong> ${fallers.map((t) => `${t.name} (${t.record}, last 10: ${t.last10})`).join(", ")} — both well off their season pace over their last 10 games.</li>
</ul>`;

    const playIn = conferences
      .map((conf) => {
        const list = byConf(conf)
          .slice()
          .sort((a, b) => a.playoffSeed - b.playoffSeed)
          .filter((t) => t.playoffSeed >= 7 && t.playoffSeed <= 10);
        return `<li><strong>${conf.replace(" Conference", "")}:</strong> ${list.map((t) => `No. ${t.playoffSeed} ${t.name} (${t.record})`).join(", ")}.</li>`;
      })
      .join("\n");

    return `${MARKER_START}
<h2>NBA Power Rankings — Week of ${dateLabel}</h2>
<table>
<thead>
<tr><th>Rank</th><th>Team</th><th>Record</th><th>Streak</th><th>Last 10</th><th>Note</th></tr>
</thead>
<tbody>
${rows}
</tbody>
</table>

<h2>Conference Snapshot</h2>
${snapshot}

<h2>Standings Battles Worth Watching</h2>
${battles}

<h2>Biggest Risers and Fallers This Week</h2>
${moversList}

<h2>Who's in the Play-In Picture Right Now?</h2>
<p>The play-in tournament takes the No. 7 through No. 10 seeds in each conference. Based on the current standings:</p>
<ul>
${playIn}
</ul>
<p>For the full chase to the title rather than just this week's snapshot, see our <a href="/blog/nba-finals-live-stream-how-to-watch-2027">NBA Finals live stream guide</a>.</p>
${MARKER_END}`;
  }

  /** Replaces only the HTML between the AUTO markers inside the live Article, leaving admin-edited prose around it untouched. */
  private async applyToArticle(autoHtml: string): Promise<boolean> {
    const article = await this.prisma.article.findUnique({ where: { site_slug: { site: ARTICLE_SITE, slug: ARTICLE_SLUG } } });
    if (!article) {
      this.logger.warn(`Article ${ARTICLE_SITE}/${ARTICLE_SLUG} not published yet — nothing to update.`);
      return false;
    }

    const start = article.content.indexOf(MARKER_START);
    const end = article.content.indexOf(MARKER_END);
    if (start === -1 || end === -1 || end < start) {
      this.logger.error(`AUTO markers not found in ${ARTICLE_SITE}/${ARTICLE_SLUG} content — skipping update. Did someone remove the <!-- AUTO:... --> comments while editing?`);
      return false;
    }

    const content = article.content.slice(0, start) + autoHtml + article.content.slice(end + MARKER_END.length);
    // Unchanged: don't bump updatedAt, which the page shows as "Updated" and dateModified.
    if (content === article.content) return true;
    const today = new Date().toISOString().slice(0, 10);
    const schemaJson = this.patchSchemaDate(article.schemaJson, today);

    await this.prisma.article.update({ where: { id: article.id }, data: { content, ...(schemaJson !== undefined && { schemaJson }) } });
    if (article.status === "PUBLISHED") this.indexNow.submit([`/blog/${ARTICLE_SLUG}`], ARTICLE_SITE);
    return true;
  }

  private patchSchemaDate(raw: string | null, today: string): string | undefined {
    if (!raw) return undefined;
    try {
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : [parsed];
      for (const node of nodes) {
        if (node?.["@type"] === "BlogPosting") node.dateModified = today;
      }
      return JSON.stringify(parsed);
    } catch {
      this.logger.warn(`Could not parse existing schemaJson for ${ARTICLE_SITE}/${ARTICLE_SLUG} — leaving it as-is.`);
      return undefined;
    }
  }
}

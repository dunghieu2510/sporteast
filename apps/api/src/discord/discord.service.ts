import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MatchStatus } from "@arena/db";
import { SITES, type MatchSummary, type SiteInfo } from "@arena/types";
import { MatchesService } from "../matches/matches.service";

const API = "https://discord.com/api/v10";
const TZ = "Asia/Ho_Chi_Minh";
const LEAGUES = ["nba-streams", "nhl", "nfl"];
const WINDOW_MS = 24 * 3_600_000;
const MESSAGE_TTL_MS = 24 * 3_600_000;

const CHANNEL_ENV: Record<string, string> = {
  methstreams: "DISCORD_CHANNEL_METHSTREAMS",
  crackstreamsv2: "DISCORD_CHANNEL_CRACKSTREAMSV2",
  crackstreameast: "DISCORD_CHANNEL_CRACKSTREAMEAST",
};

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/**
 * Posts the day's NBA/NHL/NFL schedule to each site's Discord channel, once a day, via a Discord bot.
 * Config: DISCORD_BOT_TOKEN + one DISCORD_CHANNEL_<SITE> per site; a site with no channel id is skipped.
 * Before each day's post, deletes yesterday's bot message(s) in that channel — there's exactly one
 * post a day, so "delete after 1 day" and "delete right before tomorrow's post" land at the same time.
 */
@Injectable()
export class DiscordService {
  private readonly logger = new Logger(DiscordService.name);
  private botUserId: string | null = null;

  constructor(private readonly matches: MatchesService) {}

  private get token(): string {
    return process.env.DISCORD_BOT_TOKEN ?? "";
  }

  @Cron("0 19 * * *", { timeZone: TZ })
  async postDailySchedule(): Promise<void> {
    if (!this.token) {
      this.logger.warn("DISCORD_BOT_TOKEN not set — skipping daily schedule post");
      return;
    }
    const upcoming = await this.upcomingMatches();
    for (const site of SITES) {
      const channelId = process.env[CHANNEL_ENV[site.key]];
      if (!channelId) continue;
      await this.cleanupOldMessages(channelId);
      await this.post(channelId, this.buildEmbed(site, upcoming));
    }
  }

  private async getBotUserId(): Promise<string | null> {
    if (this.botUserId) return this.botUserId;
    try {
      const res = await fetch(`${API}/users/@me`, {
        headers: { Authorization: `Bot ${this.token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.botUserId = ((await res.json()) as { id: string }).id;
      return this.botUserId;
    } catch (err: any) {
      this.logger.warn(`Could not resolve bot user id: ${err?.message ?? err}`);
      return null;
    }
  }

  /** Deletes the bot's own messages older than a day — reads the channel instead of tracking
   * message ids ourselves, so it stays correct across API restarts. */
  private async cleanupOldMessages(channelId: string): Promise<void> {
    const botUserId = await this.getBotUserId();
    if (!botUserId) return;
    try {
      const res = await fetch(`${API}/channels/${channelId}/messages?limit=50`, {
        headers: { Authorization: `Bot ${this.token}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const messages = (await res.json()) as { id: string; author: { id: string }; timestamp: string }[];
      const now = Date.now();
      const stale = messages.filter(
        (m) => m.author.id === botUserId && now - new Date(m.timestamp).getTime() > MESSAGE_TTL_MS,
      );
      for (const m of stale) {
        const del = await fetch(`${API}/channels/${channelId}/messages/${m.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bot ${this.token}` },
          signal: AbortSignal.timeout(10_000),
        });
        if (!del.ok) this.logger.warn(`Delete message ${m.id} in channel ${channelId} failed: HTTP ${del.status}`);
      }
    } catch (err: any) {
      this.logger.warn(`Cleanup for channel ${channelId} failed: ${err?.message ?? err}`);
    }
  }

  private async upcomingMatches(): Promise<MatchSummary[]> {
    const all = (await this.matches.list({ status: [MatchStatus.SCHEDULED], limit: 200 })) as unknown as MatchSummary[];
    const now = Date.now();
    return all.filter((m) => LEAGUES.includes(m.league.slug) && new Date(m.startTime).getTime() <= now + WINDOW_MS);
  }

  private buildEmbed(site: SiteInfo, matches: MatchSummary[]) {
    const byLeague = new Map<string, MatchSummary[]>();
    for (const m of matches) {
      const list = byLeague.get(m.league.slug) ?? [];
      list.push(m);
      byLeague.set(m.league.slug, list);
    }

    const fields =
      byLeague.size === 0
        ? [{ name: "Today", value: "No NBA/NHL/NFL games today." }]
        : LEAGUES.filter((slug) => byLeague.has(slug)).map((slug) => {
            const list = byLeague.get(slug)!;
            const { name, icon } = list[0].league;
            const lines = list.map((m) => `${timeFmt.format(new Date(m.startTime))} — ${m.title}`);
            return {
              name: `${icon ?? ""} ${name}`.trim(),
              value: `${lines.join("\n")}\n[View ${name} Schedule](${site.url}/sport/${slug})`,
            };
          });

    return { embeds: [{ title: "📅 Today's Schedule", color: 0x39ff88, fields, timestamp: new Date().toISOString() }] };
  }

  private async post(channelId: string, body: unknown): Promise<void> {
    try {
      const res = await fetch(`${API}/channels/${channelId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bot ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) this.logger.warn(`Post to channel ${channelId} failed: HTTP ${res.status} ${await res.text()}`);
    } catch (err: any) {
      this.logger.warn(`Post to channel ${channelId} failed: ${err?.message ?? err}`);
    }
  }
}

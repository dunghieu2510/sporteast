import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { SITES } from "@arena/types";

const ENDPOINT = "https://api.indexnow.org/indexnow";

/**
 * Notifies IndexNow-enabled search engines (Bing, Yandex, Seznam…) the moment a URL
 * is created, changed or removed, so they recrawl fast instead of waiting for the sitemap.
 *
 * Config (both required, else it no-ops):
 *   INDEXNOW_KEY          the key; a "<key>.txt" file holding it must be reachable at the site root
 *   NEXT_PUBLIC_SITE_URL  the public origin, e.g. https://methstreamsv2.com
 */
@Injectable()
export class IndexNowService implements OnModuleInit {
  private readonly logger = new Logger(IndexNowService.name);

  // Said once at startup: without this a missing key just looks like "nothing to submit".
  onModuleInit() {
    this.logger.log(this.enabled ? `Enabled for ${this.site}` : "Disabled: set INDEXNOW_KEY and NEXT_PUBLIC_SITE_URL");
  }

  // Read lazily so env loaded by ConfigModule/PM2 is always in place.
  private get key(): string {
    return process.env.INDEXNOW_KEY ?? "";
  }
  private get site(): string {
    return (process.env.INDEXNOW_SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  }

  get enabled(): boolean {
    return Boolean(this.key && this.site);
  }

  /**
   * Fire-and-forget. Accepts absolute URLs or site-relative paths ("/match/x"). Never throws.
   * `siteKey` picks the domain for content that belongs to one site; without it, this server's own.
   */
  submit(urlsOrPaths: string[], siteKey?: string): void {
    if (!this.enabled || urlsOrPaths.length === 0) return;
    const origin = SITES.find((s) => s.key === siteKey)?.url ?? this.site;
    let host: string;
    try {
      host = new URL(origin).host;
    } catch {
      return;
    }
    const urlList = [...new Set(urlsOrPaths)].map((u) =>
      /^https?:\/\//.test(u) ? u : `${origin}${u.startsWith("/") ? "" : "/"}${u}`,
    );
    void this.send(host, `${origin}/${this.key}.txt`, urlList);
  }

  private async send(host: string, keyLocation: string, urlList: string[]): Promise<void> {
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host, key: this.key, keyLocation, urlList }),
        signal: AbortSignal.timeout(10_000),
      });
      this.logger.log(`Submitted ${urlList.length} url(s) for ${host} → HTTP ${res.status}`);
    } catch (err: any) {
      this.logger.warn(`Submit failed: ${err?.message ?? err}`);
    }
  }
}

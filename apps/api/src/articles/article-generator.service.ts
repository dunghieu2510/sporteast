import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import type { ArticleTopicSuggestion } from "@arena/types";
import { PrismaService } from "../prisma/prisma.service";
import { AiSettingsService } from "./ai-settings.service";

const UPLOADS_DIR = path.join(process.cwd(), "uploads", "articles");

/** Phrases/openers that read as generic AI-written filler — the prompt bans them outright. */
const BANNED_PHRASES = [
  "in today's fast-paced world",
  "in conclusion",
  "in summary",
  "furthermore",
  "moreover",
  "it's important to note that",
  "dive into",
  "unleash",
  "elevate your experience",
  "navigating the landscape",
  "in the realm of",
];

const STRUCTURE_RULES = `
Structure:
- Title: 50-60 characters, specific (include real team/player/league names), no clickbait.
- Meta description: 140-160 characters, includes the main keyword.
- Do NOT include the title/H1 in the content body — it's rendered separately from the "title"
  field. The content starts directly with the intro paragraph.
- A direct 2-3 sentence intro — no throat-clearing, get to the point immediately.
- 3-5 H2 sections (write them as "## Heading" on their own line), each covering a distinct
  sub-topic. Vary how many H2s and their order from what a generic template would use — don't
  make every article follow the identical skeleton.
- A short FAQ section near the end with 2-3 real questions as H3s ("### Question").
- Plain paragraphs separated by a blank line. Bold text as **like this**. Lists as lines starting
  with "- ". Links as [label](/sport/slug) — markdown only, no raw HTML tags.
- 2-4 internal links to the site's own pages, using ONLY the real slugs given below — never
  invent a slug.
- 800-1500 words total. No padding or filler sentences just to hit a length.
- End with a concrete, specific closing line (a tip, a link, a forward-looking note) — never a
  formulaic "In conclusion" / "In summary" wrap-up.

Voice:
- Write like a specific, opinionated sports fan talking to another fan — not a generic blog.
- Vary sentence length deliberately: mix short punchy sentences with longer ones. Don't open every
  paragraph the same way.
- Use contractions (it's, don't, here's) and natural asides. Minor imperfection is fine and
  preferred over polished-sounding corporate prose.
- Use specific facts (real dates, scores, stats, names) found via web search instead of vague,
  safe-sounding statements. If you're not sure of a specific number, say so rather than inventing one.
- Never use these phrases or anything that reads like them: ${BANNED_PHRASES.map((p) => `"${p}"`).join(", ")}.
`;

interface Draft {
  title: string;
  excerpt: string;
  metaTitle: string;
  metaDescription: string;
  content: string;
  imagePrompt: string;
}

function extractJson(text: string): any {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("Model did not return JSON");
  return JSON.parse(text.slice(start, end + 1));
}

@Injectable()
export class ArticleGeneratorService {
  private readonly logger = new Logger(ArticleGeneratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiSettings: AiSettingsService,
  ) {}

  async generateDraft(topic: string, site: string): Promise<{ draft: Draft; coverImage: string | null }> {
    const setting = await this.aiSettings.getRaw();
    if (!setting.apiKey) throw new BadRequestException("No AI provider API key configured — set one in Admin → Settings.");

    const categories = await this.prisma.category.findMany({ where: { site, active: true }, select: { slug: true, name: true } });
    const homePage = await this.prisma.page.findUnique({ where: { site_slug: { site, slug: "home" } }, select: { content: true } });
    const voiceSample = homePage?.content ? homePage.content.replace(/<[^>]+>/g, " ").slice(0, 800) : "";

    const prompt = this.buildPrompt(topic, categories, voiceSample);
    const raw = await this.callProvider(setting.provider, setting.apiKey, setting.model, prompt);

    let draft: Draft;
    try {
      draft = extractJson(raw);
    } catch (err: any) {
      throw new BadRequestException(`AI provider returned something that isn't valid JSON: ${err?.message ?? err}`);
    }

    let coverImage: string | null = null;
    if (setting.provider === "openai") {
      try {
        coverImage = await this.generateCoverImage(setting.apiKey, draft.imagePrompt || draft.title);
      } catch (err: any) {
        this.logger.warn(`Cover image generation failed: ${err?.message ?? err}`);
      }
    }

    return { draft, coverImage };
  }

  async suggestTopics(site: string, count = 5): Promise<ArticleTopicSuggestion[]> {
    const setting = await this.aiSettings.getRaw();
    if (!setting.apiKey) throw new BadRequestException("No AI provider API key configured — set one in Admin → Settings.");

    const [upcoming, existing] = await Promise.all([
      this.prisma.match.findMany({
        where: { status: { in: ["SCHEDULED", "LIVE"] } },
        orderBy: { startTime: "asc" },
        take: 25,
        select: { title: true, startTime: true, league: { select: { name: true, slug: true } } },
      }),
      this.prisma.article.findMany({ where: { site }, select: { title: true, sourceTopic: true }, take: 100 }),
    ]);

    const prompt = `You're brainstorming article topics for a free live sports streaming website.

Upcoming games (next slate): ${upcoming.map((m) => `${m.title} (${m.league.name}, ${m.startTime})`).join("; ") || "none available"}.

Topics already covered on this site — do NOT suggest anything close to these: ${
      existing.map((a) => a.title || a.sourceTopic).join("; ") || "none yet"
    }.

Suggest ${count} new article topics. Each must be a SPECIFIC angle, not a generic category
("Lakers vs Celtics Christmas Day: where to watch for free" — not "NBA Preview").

Respond with ONLY a JSON array, no markdown fences, no other text, shaped exactly like:
[{"title": "...", "reason": "why this is worth writing now", "categorySlug": "nba-streams or null"}]`;

    const raw = await this.callProvider(setting.provider, setting.apiKey, setting.model, prompt, false);
    const start = raw.indexOf("[");
    const end = raw.lastIndexOf("]");
    if (start === -1 || end === -1) throw new BadRequestException("AI provider did not return a JSON array of suggestions.");
    return JSON.parse(raw.slice(start, end + 1));
  }

  private buildPrompt(topic: string, categories: { slug: string; name: string }[], voiceSample: string): string {
    const slugs = categories.map((c) => `/sport/${c.slug} (${c.name})`).join(", ");
    return `Research this topic using web search, then write an SEO article about it for a free live sports
streaming website. Topic: "${topic}"

Only link internally to these real pages: ${slugs || "(none available — skip internal links)"}.

${voiceSample ? `Match this site's existing voice (sample from its homepage):\n"""${voiceSample}"""\n` : ""}
${STRUCTURE_RULES}

Respond with ONLY a single JSON object, no markdown fences, no other text, shaped exactly like:
{"title": "...", "excerpt": "1-2 sentence summary for the blog list page", "metaTitle": "...",
 "metaDescription": "...", "content": "the article body only, in the markdown subset described above — no title/H1",
 "imagePrompt": "a short description for a retro 8-bit pixel-art cover illustration for this
 article — no real people, no logos, no text in the image, just a generic sports-themed scene"}`;
  }

  /** Runs the configured provider's call and turns any failure (bad key, network, non-2xx, timeout)
   * into a BadRequestException carrying the real message, so the admin UI shows it instead of a
   * generic 500. */
  private async callProvider(provider: string, apiKey: string, model: string | null, prompt: string, withSearch = true): Promise<string> {
    try {
      return provider === "openai" ? await this.callOpenAi(apiKey, model, prompt, withSearch) : await this.callAnthropic(apiKey, model, prompt, withSearch);
    } catch (err: any) {
      this.logger.warn(`${provider} call failed: ${err?.message ?? err}`);
      throw new BadRequestException(`AI provider call failed: ${err?.message ?? err}`);
    }
  }

  private async callAnthropic(apiKey: string, model: string | null, prompt: string, withSearch = true): Promise<string> {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: model || "claude-sonnet-5-5",
        max_tokens: 8192,
        ...(withSearch && { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5 }] }),
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { content: { type: string; text?: string }[] };
    const textBlocks = body.content.filter((b) => b.type === "text" && b.text);
    if (!textBlocks.length) throw new Error("Anthropic response had no text content");
    return textBlocks[textBlocks.length - 1].text!;
  }

  private async callOpenAi(apiKey: string, model: string | null, prompt: string, withSearch = true): Promise<string> {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: model || "gpt-5",
        ...(withSearch && { tools: [{ type: "web_search" }] }),
        input: prompt,
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`OpenAI API ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { output: { type: string; content?: { type: string; text?: string }[] }[] };
    const message = body.output.find((o) => o.type === "message");
    const textItem = message?.content?.find((c) => c.type === "output_text" && c.text);
    if (!textItem?.text) throw new Error("OpenAI response had no output text");
    return textItem.text;
  }

  private async generateCoverImage(apiKey: string, prompt: string): Promise<string> {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1536x1024" }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`OpenAI Images API ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { data: { b64_json: string }[] };
    const b64 = body.data[0]?.b64_json;
    if (!b64) throw new Error("OpenAI Images API returned no image data");

    await mkdir(UPLOADS_DIR, { recursive: true });
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
    await writeFile(path.join(UPLOADS_DIR, filename), Buffer.from(b64, "base64"));
    // NestFactory.create()'s global prefix ("api") applies to every controller, UploadsController
    // included — the served route is /api/uploads/articles/:file, so the stored path must match.
    return `/api/uploads/articles/${filename}`;
  }
}

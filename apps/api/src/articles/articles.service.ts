import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { isValidSite } from "@arena/types";
import { PrismaService } from "../prisma/prisma.service";
import { IndexNowService } from "../indexnow/indexnow.service";
import { ArticleGeneratorService } from "./article-generator.service";

/** Article.title is a plain VARCHAR(191) column — Prisma throws an unhandled P2000 (500) on
 * insert if it overflows, so always clamp before it reaches the DB. */
const TITLE_MAX = 191;
const clampTitle = (s: string) => (s.length > TITLE_MAX ? `${s.slice(0, TITLE_MAX - 1)}…` : s);

const UPLOADS_DIR = path.join(process.cwd(), "uploads", "articles");
const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

function siteOf(site: string | undefined): string {
  if (!site || !isValidSite(site)) throw new BadRequestException(`Unknown site "${site}"`);
  return site;
}

@Injectable()
export class ArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: ArticleGeneratorService,
    private readonly indexNow: IndexNowService,
  ) {}

  listPublished(site?: string) {
    return this.prisma.article.findMany({
      where: { site: siteOf(site), status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
    });
  }

  async getPublishedBySlug(slug: string, site?: string) {
    const row = await this.prisma.article.findUnique({ where: { site_slug: { site: siteOf(site), slug } } });
    if (!row || row.status !== "PUBLISHED") throw new NotFoundException(`Article "${slug}" not found`);
    return row;
  }

  // ───── Admin ─────

  listAll(site?: string) {
    return this.prisma.article.findMany({ where: { site: siteOf(site) }, orderBy: { createdAt: "desc" } });
  }

  async getById(id: string) {
    const row = await this.prisma.article.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Article not found");
    return row;
  }

  async generate(topic: string, site?: string) {
    const s = siteOf(site);
    if (!topic?.trim()) throw new BadRequestException(`"topic" is required`);
    const { draft, coverImage } = await this.generator.generateDraft(topic.trim(), s);
    const title = clampTitle(draft.title);

    const baseSlug = slugify(title) || slugify(topic.trim()) || "article";
    let slug = baseSlug;
    for (let i = 2; await this.prisma.article.findUnique({ where: { site_slug: { site: s, slug } } }); i++) {
      slug = `${baseSlug}-${i}`;
    }

    return this.prisma.article.create({
      data: {
        site: s,
        slug,
        title,
        excerpt: draft.excerpt,
        content: draft.content,
        coverImage,
        metaTitle: draft.metaTitle,
        metaDescription: draft.metaDescription,
        sourceTopic: topic.trim(),
        status: "DRAFT",
      },
    });
  }

  suggestTopics(site?: string) {
    return this.generator.suggestTopics(siteOf(site));
  }

  /** Blank draft for writing by hand — no AI call. */
  async createManual(title: string, site?: string) {
    const s = siteOf(site);
    const trimmed = title?.trim() ?? "";
    if (!trimmed) throw new BadRequestException(`"title" is required`);
    if (trimmed.length > TITLE_MAX) throw new BadRequestException(`"title" must be at most ${TITLE_MAX} characters`);

    const baseSlug = slugify(trimmed) || "article";
    let slug = baseSlug;
    for (let i = 2; await this.prisma.article.findUnique({ where: { site_slug: { site: s, slug } } }); i++) {
      slug = `${baseSlug}-${i}`;
    }

    return this.prisma.article.create({
      data: { site: s, slug, title: trimmed, content: "", sourceTopic: "(manual)", status: "DRAFT" },
    });
  }

  /** Admin-uploaded cover/content image — saved alongside the AI-generated ones, same naming scheme. */
  async saveUploadedImage(file?: { buffer: Buffer; mimetype: string }) {
    if (!file) throw new BadRequestException(`"file" is required`);
    const ext = EXT_BY_MIME[file.mimetype];
    if (!ext) throw new BadRequestException("Only PNG, JPEG, WEBP or GIF images are allowed");

    await mkdir(UPLOADS_DIR, { recursive: true });
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await writeFile(path.join(UPLOADS_DIR, filename), file.buffer);
    // Served route is /api/uploads/articles/:file — the global "api" prefix applies to every
    // controller, UploadsController included.
    return { url: `/api/uploads/articles/${filename}` };
  }

  async update(id: string, body: Record<string, unknown>) {
    await this.getById(id);
    const data: Record<string, unknown> = {};
    for (const key of ["title", "excerpt", "content", "coverImage", "metaTitle", "metaDescription"] as const) {
      if (typeof body[key] === "string") data[key] = body[key];
    }
    if (typeof data.title === "string" && data.title.length > TITLE_MAX) {
      throw new BadRequestException(`"title" must be at most ${TITLE_MAX} characters`);
    }
    if (typeof body.schemaJson === "string") {
      const trimmed = body.schemaJson.trim();
      if (trimmed) {
        try {
          JSON.parse(trimmed);
        } catch {
          throw new BadRequestException(`"schemaJson" must be valid JSON`);
        }
      }
      data.schemaJson = trimmed || null;
    }
    const row = await this.prisma.article.update({ where: { id }, data });
    if (row.status === "PUBLISHED") this.indexNow.submit([`/blog/${row.slug}`], row.site);
    return row;
  }

  /** Publishes one draft into a row per selected site (the draft's own site included if listed). */
  async publish(id: string, sites: string[]) {
    if (!Array.isArray(sites) || !sites.length) throw new BadRequestException(`"sites" must be a non-empty array`);
    for (const s of sites) siteOf(s);

    const source = await this.getById(id);
    const now = new Date();
    const results = [];
    for (const site of sites) {
      if (site === source.site) {
        results.push(await this.prisma.article.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: now } }));
        continue;
      }
      let slug = source.slug;
      for (let i = 2; await this.prisma.article.findUnique({ where: { site_slug: { site, slug } } }); i++) {
        slug = `${source.slug}-${i}`;
      }
      results.push(
        await this.prisma.article.create({
          data: {
            site,
            slug,
            title: source.title,
            excerpt: source.excerpt,
            content: source.content,
            coverImage: source.coverImage,
            metaTitle: source.metaTitle,
            metaDescription: source.metaDescription,
            schemaJson: source.schemaJson,
            sourceTopic: source.sourceTopic,
            status: "PUBLISHED",
            publishedAt: now,
          },
        }),
      );
    }
    for (const row of results) this.indexNow.submit([`/blog/${row.slug}`, "/blog"], row.site);
    return results;
  }

  async remove(id: string) {
    const row = await this.getById(id);
    await this.prisma.article.delete({ where: { id } });
    // Recrawl the now-gone URL so engines drop it. Drafts were never public.
    if (row.status === "PUBLISHED") this.indexNow.submit([`/blog/${row.slug}`, "/blog"], row.site);
    return { deleted: id };
  }
}

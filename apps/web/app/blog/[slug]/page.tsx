import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getArticle } from "@/lib/api";
import { SITE_NAME, SITE_URL, articleJsonLd, articleUrl, jsonLdString, pageTitle, socialTitle, withByline } from "@/lib/seo";
import { languageAlternates, localizedHref } from "@/lib/i18n";
import { getDictionary, getLocale } from "@/lib/i18n-server";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { RichText } from "@/components/rich-text";
import { formatFullDate, formatMonthYear } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { data: article } = await getArticle(slug);
  if (!article) return { title: "Not found", robots: { index: false } };

  const title = article.metaTitle ?? article.title;
  const description = article.metaDescription ?? article.excerpt ?? undefined;
  const locale = await getLocale();
  return {
    title: pageTitle(title),
    description,
    alternates: {
      canonical: `${SITE_URL}${localizedHref(locale, `/blog/${slug}`)}`,
      languages: languageAlternates(SITE_URL, `/blog/${slug}`),
    },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      url: articleUrl(slug),
      title: socialTitle(title),
      description,
      ...(article.coverImage && { images: [{ url: article.coverImage }] }),
    },
    twitter: { card: "summary_large_image", title: socialTitle(title), description },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const [{ data: article }, { locale }] = await Promise.all([getArticle(slug), getDictionary()]);
  if (!article) notFound();

  // Admin JSON-LD is usually just FAQPage, so keep the auto BlogPosting unless it brings its own article node.
  let custom: unknown = null;
  if (article.schemaJson) {
    try {
      custom = JSON.parse(article.schemaJson);
    } catch {
      // Already validated on save, but DB data can drift.
    }
  }
  const hasArticleNode = /"@type":"(BlogPosting|Article|NewsArticle)"/.test(JSON.stringify(custom));
  const auto = articleJsonLd(article);
  const { author, datePublished, dateModified } = auto;
  const schemas = [hasArticleNode ? null : auto, withByline(custom, { author, datePublished, dateModified })].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(schema) }} />
      ))}

      <Breadcrumbs
        items={[
          { name: "Home", href: localizedHref(locale, "/") },
          { name: "Blog", href: localizedHref(locale, "/blog") },
          { name: article.title, href: localizedHref(locale, `/blog/${article.slug}`) },
        ]}
      />

      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{article.title}</h1>
        <p className="mt-1 text-sm text-muted">
          By{" "}
          <Link rel="author" href={localizedHref(locale, "/about")} className="underline hover:text-white">
            {SITE_NAME}
          </Link>
          {article.publishedAt && (
            <>
              {" · Published "}
              <time dateTime={article.publishedAt}>{formatFullDate(article.publishedAt)}</time>
            </>
          )}
          {" · Updated "}
          <time dateTime={article.updatedAt}>{formatMonthYear(article.updatedAt)}</time>
        </p>
      </header>

      {article.coverImage && (
        <div className="relative aspect-[16/9] overflow-hidden border-2 border-pixel-ink">
          <Image src={article.coverImage} alt={article.title} fill className="object-cover" priority />
        </div>
      )}

      <RichText text={article.content} />
    </div>
  );
}

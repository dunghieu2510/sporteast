import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import { getArticle } from "@/lib/api";
import { SITE_NAME, SITE_URL, articleJsonLd, articleUrl, jsonLdString } from "@/lib/seo";
import { languageAlternates, localizedHref } from "@/lib/i18n";
import { getDictionary } from "@/lib/i18n-server";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { RichText } from "@/components/rich-text";
import { formatEtDate } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { data: article } = await getArticle(slug);
  if (!article) return { title: "Not found", robots: { index: false } };

  const title = article.metaTitle ?? article.title;
  const description = article.metaDescription ?? article.excerpt ?? undefined;
  return {
    title,
    description,
    alternates: { canonical: articleUrl(slug), languages: languageAlternates(SITE_URL, `/blog/${slug}`) },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      url: articleUrl(slug),
      title: `${title} · ${SITE_NAME}`,
      description,
      ...(article.coverImage && { images: [{ url: article.coverImage }] }),
    },
    twitter: { card: "summary_large_image", title: `${title} · ${SITE_NAME}`, description },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const [{ data: article }, { locale }] = await Promise.all([getArticle(slug), getDictionary()]);
  if (!article) notFound();

  return (
    <div className="flex flex-col gap-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(articleJsonLd(article)) }} />

      <Breadcrumbs
        items={[
          { name: "Home", href: localizedHref(locale, "/") },
          { name: "Blog", href: localizedHref(locale, "/blog") },
          { name: article.title, href: localizedHref(locale, `/blog/${article.slug}`) },
        ]}
      />

      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{article.title}</h1>
        {article.publishedAt && (
          <p className="mt-1 text-sm text-muted">{formatEtDate(article.publishedAt.slice(0, 10))}</p>
        )}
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

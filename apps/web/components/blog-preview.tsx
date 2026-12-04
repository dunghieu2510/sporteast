import Link from "next/link";
import Image from "next/image";
import { getArticles } from "@/lib/api";
import { localizedHref } from "@/lib/i18n";
import { getDictionary } from "@/lib/i18n-server";
import { formatEtDate } from "@/lib/format";

const COUNT = 6;

export async function BlogPreview() {
  const [{ data: articles }, { locale, t }] = await Promise.all([getArticles(), getDictionary()]);
  const latest = articles?.slice(0, COUNT) ?? [];
  if (!latest.length) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-2xl font-bold tracking-tight">{t.blogSectionTitle}</h2>
        <Link href={localizedHref(locale, "/blog")} className="shrink-0 text-sm text-neon hover:text-white">
          {t.viewAllArticles}
        </Link>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {latest.map((a) => (
          <Link key={a.id} href={localizedHref(locale, `/blog/${a.slug}`)} className="pixel-row group flex flex-col overflow-hidden">
            {a.coverImage && (
              <div className="relative aspect-[16/9]">
                <Image src={a.coverImage} alt={a.title} fill className="object-cover" />
              </div>
            )}
            <div className="flex flex-1 flex-col gap-2 p-4">
              <h3 className="font-display text-base font-bold text-white group-hover:text-neon">{a.title}</h3>
              {a.excerpt && <p className="line-clamp-3 text-sm text-muted">{a.excerpt}</p>}
              {a.publishedAt && (
                <span className="tabular mt-auto pt-2 text-xs text-white/50">{formatEtDate(a.publishedAt.slice(0, 10))}</span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

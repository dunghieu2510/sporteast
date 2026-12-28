import Link from "next/link";
import { getCategories, getMatches } from "@/lib/api";
import { formatKickoff } from "@/lib/format";

/** A deleted match page 404s (finished matches get purged from the DB) — rather than dead-end
 * the visitor, or soft-404 them to the homepage, show real live/upcoming games and the main
 * category links right here. */
export default async function NotFound() {
  const [{ data: matches }, { data: categories }] = await Promise.all([
    getMatches({ status: ["SCHEDULED", "LIVE"], limit: 5 }),
    getCategories(),
  ]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-6 py-20 text-center">
      <p className="font-display text-7xl font-bold text-neon">404</p>
      <p className="text-muted">This page went out of bounds — that match is no longer available.</p>
      <Link href="/" className="rounded-full bg-white/10 px-5 py-2 text-sm hover:bg-white/15">
        Back to schedule
      </Link>

      {!!matches?.length && (
        <div className="w-full text-left">
          <h2 className="mb-3 font-display text-sm font-bold text-white/80">Live &amp; upcoming right now</h2>
          <ul className="flex flex-col gap-1.5">
            {matches.map((m) => (
              <li key={m.id}>
                <Link href={`/match/${m.slug}`} className="pixel-row flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0 break-words text-white/90">{m.title}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {m.status === "LIVE" ? "LIVE" : formatKickoff(m.startTime)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!!categories?.length && (
        <div className="w-full">
          <h2 className="mb-3 font-display text-sm font-bold text-white/80">Browse by sport</h2>
          <div className="flex flex-wrap justify-center gap-2">
            {categories.map((c) => (
              <Link key={c.slug} href={`/sport/${c.slug}`} className="pixel-btn px-3 py-1.5 text-xs font-semibold text-white">
                {c.icon} {c.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

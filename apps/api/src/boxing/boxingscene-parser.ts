/** One bout parsed from a boxingscene.com schedule card. */
export interface ParsedBoxingFight {
  belt: string | null;
  fighter1: string;
  fighter2: string;
  order: number;
}

/** One fight night parsed from the schedule page. */
export interface ParsedBoxingEvent {
  eventId: string;
  name: string;
  /** YYYY-MM-DD, no time of day — the source page doesn't give one. */
  date: string;
  venueName: string | null;
  venueRegion: string | null;
  fights: ParsedBoxingFight[];
}

/**
 * Next.js streams page data across many `self.__next_f.push([id,"..."])` calls, and a single
 * JSON value can be split mid-token across two of them — naively treating the raw HTML as one
 * string leaves `</script><script>self.__next_f.push([1,"` boilerplate inside the split value.
 * Pull out just the pushed string literals (JSON-unescaping each one properly) and join them, so
 * the reconstructed text is the real data stream with the script-tag wrapper removed.
 */
function reassembleNextData(html: string): string {
  let out = "";
  for (const m of html.matchAll(/self\.__next_f\.push\(\[\d+,"((?:[^"\\]|\\.)*)"\]\)/g)) {
    try {
      out += JSON.parse(`"${m[1]}"`);
    } catch {
      // not a valid string escape sequence in this chunk — skip rather than corrupt the stream
    }
  }
  return out;
}

/**
 * boxingscene.com/schedule has no public API — this pulls the event/fight/venue objects straight
 * out of the Next.js RSC payload embedded in the server-rendered HTML. Each object is flat (no
 * braces nested inside it), so a bounded `[^{}]*` match + JSON.parse reads it reliably without
 * needing to understand the surrounding Flight-protocol wrapper.
 */
export function parseBoxingScheduleHtml(html: string): ParsedBoxingEvent[] {
  const text = reassembleNextData(html);

  const headers = new Map<string, { name: string; index: number }>();
  for (const m of text.matchAll(/\{"id":(\d+),"name":"([^"]*)","slug":"[^"]*","image":/g)) {
    headers.set(m[1], { name: m[2], index: m.index! });
  }

  const venues: { name: string; region: string; index: number }[] = [];
  for (const m of text.matchAll(/\{"id":\d+,"name":"([^"]*)","region_display_name":"([^"]*)"\}/g)) {
    venues.push({ name: m[1], region: m[2], index: m.index! });
  }

  const fightsByEvent = new Map<string, (ParsedBoxingFight & { date: string; index: number })[]>();
  for (const m of text.matchAll(/\{"id":\d+,[^{}]*"fighter1_name":"[^"]*"[^{}]*\}/g)) {
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(m[0]);
    } catch {
      continue; // a chunk-boundary split landed inside this one — skip rather than guess
    }
    const eventId = obj.event_id;
    const fighter1 = obj.fighter1_name;
    const fighter2 = obj.fighter2_name;
    if (typeof eventId !== "number" || typeof fighter1 !== "string" || typeof fighter2 !== "string") continue;
    const key = String(eventId);
    const list = fightsByEvent.get(key) ?? [];
    list.push({
      belt: typeof obj.belt === "string" ? obj.belt : null,
      fighter1,
      fighter2,
      order: typeof obj.fight_number === "number" ? obj.fight_number : typeof obj.event_ordinal === "number" ? obj.event_ordinal : 999,
      date: typeof obj.fight_date === "string" ? obj.fight_date : "",
      index: m.index!,
    });
    fightsByEvent.set(key, list);
  }

  /** The nearest match at or after `afterIndex` — venue/date objects for an event sit right after its header. */
  function nearestAfter<T extends { index: number }>(items: T[], afterIndex: number, maxDistance = 3000): T | null {
    let best: T | null = null;
    for (const it of items) {
      if (it.index >= afterIndex && it.index - afterIndex < maxDistance && (!best || it.index < best.index)) best = it;
    }
    return best;
  }

  const events: ParsedBoxingEvent[] = [];
  for (const [eventId, header] of headers) {
    const fights = fightsByEvent.get(eventId);
    if (!fights?.length) continue; // e.g. a journalist bio card matches the header shape too, by coincidence
    fights.sort((a, b) => a.order - b.order);
    const venue = nearestAfter(venues, header.index);
    events.push({
      eventId,
      name: header.name,
      date: fights.find((f) => f.date)?.date ?? "",
      venueName: venue?.name ?? null,
      venueRegion: venue?.region ?? null,
      fights: fights.map(({ belt, fighter1, fighter2, order }) => ({ belt, fighter1, fighter2, order })),
    });
  }
  return events;
}

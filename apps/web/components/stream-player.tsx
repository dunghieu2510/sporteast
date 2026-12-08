"use client";

import { useState } from "react";
import type { StreamSummary } from "@arena/types";
import { formatViewers } from "@/lib/format";
import { PlayFacade } from "@/components/embed-player";

/** Legacy single-channel stream player (falls back to this when there are no admin embeds). */
export function StreamPlayer({ stream }: { stream?: StreamSummary }) {
  const [playing, setPlaying] = useState(false);

  return (
    <section className="flex flex-col gap-3">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black">
        {stream?.embedUrl ? (
          playing ? (
            <iframe
              src={stream.embedUrl}
              title={stream.title}
              className="absolute inset-0 size-full"
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <PlayFacade label={stream.title} onPlay={() => setPlaying(true)} />
          )
        ) : (
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">
            <div>
              <div className="mb-2 text-4xl">▶</div>
              {stream
                ? "HLS player (hls.js / Vidstack) mounts here using the stream's playbackId."
                : "No channel is broadcasting this game yet."}
            </div>
          </div>
        )}
      </div>
      {stream && (
        <div className="flex items-center justify-between gap-4 text-sm">
          <div>
            <p className="font-semibold">{stream.title}</p>
            <p className="text-muted">
              @{stream.channel.handle}
              {stream.channel.isVerified && <span className="ml-1 text-neon">✔</span>}
            </p>
          </div>
          <span className="tabular shrink-0 text-muted">👁 {formatViewers(stream.viewerPeak)}</span>
        </div>
      )}
    </section>
  );
}

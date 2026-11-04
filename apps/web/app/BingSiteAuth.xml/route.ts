import { SITE_KEY } from "@/lib/api";

// Bing Webmaster Tools verification — one fixed filename shared by all sites, so the
// hash served must depend on which site this deployment is (SITE_KEY), unlike a static
// public/ file which would be identical across all 3 checkouts.
const HASHES: Record<string, string> = {
  methstreams: "B754FEBC8A86F7B2F5C52CA74E63AD67",
  crackstreameast: "EC3376F08D2B0C46CD2DEC7030A75C47",
  crackstreamsv2: "342203A840D059F659F455FFD5F34ED6",
};

export function GET() {
  const hash = HASHES[SITE_KEY];
  if (!hash) return new Response("Not found", { status: 404 });
  return new Response(`<?xml version="1.0"?>\n<users>\n\t<user>${hash}</user>\n</users>\n`, {
    headers: { "Content-Type": "application/xml" },
  });
}

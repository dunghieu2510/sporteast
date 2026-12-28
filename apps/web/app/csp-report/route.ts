/** Collects CSP report-only violations: one log line per new directive + blocked URL (`pm2 logs`). */
const seen = new Set<string>();

export async function POST(req: Request) {
  try {
    const report = JSON.parse((await req.text()).slice(0, 8000))["csp-report"];
    // Public endpoint: keep only two short fields, and stop remembering/logging after 200 distinct ones.
    const line = JSON.stringify([
      String(report["effective-directive"] ?? report["violated-directive"]).slice(0, 40),
      String(report["blocked-uri"]).split("?")[0].slice(0, 160),
    ]);
    if (!seen.has(line) && seen.size < 200) {
      seen.add(line);
      console.warn(`[csp] ${line}`);
    }
  } catch {
    // Not a CSP report — ignore.
  }
  return new Response(null, { status: 204 });
}

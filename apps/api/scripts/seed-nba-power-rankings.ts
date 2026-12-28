/**
 * Creates/overwrites the nba-power-rankings Article directly in the DB —
 * bypasses the admin web editor entirely. The admin's RichTextEditor can't
 * round-trip <table> markup or HTML comments (no Table extension in TipTap,
 * sanitize-html's allowlist has no table tags), so pasting this through the
 * CMS loses the ranking table and the <!-- AUTO:... --> markers every time
 * Visual mode gets touched. Writing it straight to the DB sidesteps that.
 *
 * Run from repo root so .env is loaded (DATABASE_URL decides which DB this
 * touches — point it at the server's .env to seed production):
 *   npx dotenv -e .env -- npx tsx apps/api/scripts/seed-nba-power-rankings.ts
 *
 * Safe to re-run: upserts by (site, slug), so NbaStandingsService's next
 * 10-minute sync will immediately start refreshing the AUTO block from here.
 */
import { PrismaClient } from "@arena/db";

const prisma = new PrismaClient();
const SITE = "methstreams";
const SLUG = "nba-power-rankings";

// Keep dates and team names out of this text: only the AUTO block refreshes itself.
const TITLE = "NBA Power Rankings 2026-27: All 30 Teams Ranked";
const EXCERPT =
  "NBA Power Rankings for all 30 teams, built from the latest standings, point differential, and last-10 records — see who's rising, who's falling, and where the play-in race stands right now.";
const META_TITLE = TITLE;
const META_DESCRIPTION =
  "NBA Power Rankings for all 30 teams, based on current records and point differential. Updated automatically through the 2026-27 season — see who's rising and falling.";

const CONTENT = `<p>The NBA standings split teams by conference. The <a href="/">Methstreams</a> <strong>NBA Power Rankings</strong> put all 30 teams in one list and show each team's streak and last-10 record beside its overall mark. The table refreshes automatically during the season, and you can track every game live on our <a href="/sport/nba-streams">nba streams</a> hub.</p>

<h2>How We Rank: Methodology</h2>
<p>Teams are ranked across both conferences by winning percentage, with point differential (the average margin of victory or defeat) breaking ties. Streak and last-10 record are shown next to each team so you can see who is running hotter or colder than their season record.</p>

<!-- AUTO:NBA-POWER-RANKINGS:START -->
<h2>NBA Power Rankings — Week of December 26, 2026</h2>
<table>
<thead>
<tr><th>Rank</th><th>Team</th><th>Record</th><th>Streak</th><th>Last 10</th><th>Note</th></tr>
</thead>
<tbody>
<tr><td>1</td><td>San Antonio Spurs</td><td>27-6</td><td>W4</td><td>9-1</td><td>Best record in the league, best home mark (12-4) and league-best point differential of their own tier.</td></tr>
<tr><td>2</td><td>Boston Celtics</td><td>23-8</td><td>W11</td><td>10-0</td><td>Unbeaten in 11 straight and the league's single best point differential (+10.3). The hottest team in basketball right now.</td></tr>
<tr><td>3</td><td>Los Angeles Lakers</td><td>23-8</td><td>L2</td><td>7-3</td><td>Same record as Boston but a much thinner +3.9 differential, and currently on a two-game slide.</td></tr>
<tr><td>4</td><td>Houston Rockets</td><td>22-8</td><td>W1</td><td>7-3</td><td>Elite at home (14-2) with a +9.2 differential — one of the most efficient teams in the league.</td></tr>
<tr><td>5</td><td>Minnesota Timberwolves</td><td>21-10</td><td>W1</td><td>6-4</td><td>Perfect in the division (6-0) and a top-five point differential (+7.0).</td></tr>
<tr><td>6</td><td>Memphis Grizzlies</td><td>21-11</td><td>W2</td><td>6-4</td><td>Dominant on the road (12-3) and climbing with back-to-back wins.</td></tr>
<tr><td>7</td><td>Miami Heat</td><td>20-11</td><td>L2</td><td>6-4</td><td>Tied with Philadelphia for the East's third-best record, but a +0.2 differential suggests this record is close to the team's true level.</td></tr>
<tr><td>8</td><td>Philadelphia 76ers</td><td>20-11</td><td>W1</td><td>4-6</td><td>Same record as Miami, but a -1.3 differential and a 4-6 mark over the last 10 — a classic regression-candidate profile.</td></tr>
<tr><td>9</td><td>Atlanta Hawks</td><td>18-11</td><td>W1</td><td>5-5</td><td>Strong on the road (10-5) with a positive +2.8 differential.</td></tr>
<tr><td>10</td><td>Dallas Mavericks</td><td>18-11</td><td>W3</td><td>6-4</td><td>Same record as Atlanta and riding a three-game winning streak, but a weaker division mark (1-4) holds them just behind.</td></tr>
<tr><td>11</td><td>Denver Nuggets</td><td>16-12</td><td>W2</td><td>5-5</td><td>Two straight wins and a positive +1.2 differential keep the Nuggets comfortably in the West's top half.</td></tr>
<tr><td>12</td><td>Detroit Pistons</td><td>17-13</td><td>L1</td><td>4-6</td><td>Best differential (+3.0) among this group of three teams tied near .567.</td></tr>
<tr><td>13</td><td>Portland Trail Blazers</td><td>17-13</td><td>L2</td><td>3-7</td><td>Same record as Detroit, but a cold 3-7 stretch over the last 10 games is a real warning sign.</td></tr>
<tr><td>14</td><td>Oklahoma City Thunder</td><td>16-14</td><td>W1</td><td>6-4</td><td>Hovering at .533 with a positive +2.4 differential — the West's ninth seed for now.</td></tr>
<tr><td>15</td><td>Orlando Magic</td><td>15-14</td><td>L1</td><td>6-4</td><td>Just above .500, propped up by an excellent 12-5 road record.</td></tr>
<tr><td>16</td><td>Golden State Warriors</td><td>15-15</td><td>L2</td><td>4-6</td><td>A perfectly even record with a slightly negative -0.5 differential.</td></tr>
<tr><td>17</td><td>Phoenix Suns</td><td>15-15</td><td>L1</td><td>6-4</td><td>Tied with Golden State in record, but a weaker -1.6 differential drops them one spot.</td></tr>
<tr><td>18</td><td>New York Knicks</td><td>15-16</td><td>L4</td><td>3-7</td><td>This week's biggest faller: a four-game losing streak and a 3-7 mark over the last 10.</td></tr>
<tr><td>19</td><td>Cleveland Cavaliers</td><td>14-17</td><td>W3</td><td>5-5</td><td>Below .500 overall but trending up on a three-game winning streak — one to watch.</td></tr>
<tr><td>20</td><td>Indiana Pacers</td><td>13-17</td><td>W1</td><td>7-3</td><td>A 7-3 mark over the last 10 games is the best of any team below .500 in this group.</td></tr>
<tr><td>21</td><td>Chicago Bulls</td><td>13-17</td><td>W1</td><td>5-5</td><td>Same record as Indiana but a weaker -3.0 differential.</td></tr>
<tr><td>22</td><td>Toronto Raptors</td><td>12-18</td><td>L2</td><td>4-6</td><td>Currently on a two-game slide, sitting 10.5 games back in the East.</td></tr>
<tr><td>23</td><td>Charlotte Hornets</td><td>11-18</td><td>W2</td><td>6-4</td><td>Two straight wins give Charlotte some momentum despite a rough overall record.</td></tr>
<tr><td>24</td><td>Brooklyn Nets</td><td>11-19</td><td>L1</td><td>6-4</td><td>A 0-5 division record is the one real outlier in an otherwise middling profile.</td></tr>
<tr><td>25</td><td>Washington Wizards</td><td>11-20</td><td>L1</td><td>4-6</td><td>A -6.2 point differential is among the league's worst.</td></tr>
<tr><td>26</td><td>Utah Jazz</td><td>8-23</td><td>W1</td><td>4-6</td><td>Deep in the lottery tier but snapped a skid with a recent win.</td></tr>
<tr><td>27</td><td>New Orleans Pelicans</td><td>8-24</td><td>L6</td><td>1-9</td><td>A six-game losing streak and a 1-9 mark over the last 10 — one of the league's coldest teams.</td></tr>
<tr><td>28</td><td>LA Clippers</td><td>6-23</td><td>W1</td><td>2-8</td><td>Last in the Pacific Division, with a -7.5 point differential.</td></tr>
<tr><td>29</td><td>Milwaukee Bucks</td><td>5-27</td><td>L9</td><td>1-9</td><td>A nine-game losing streak and the East's worst record by a wide margin.</td></tr>
<tr><td>30</td><td>Sacramento Kings</td><td>4-25</td><td>L3</td><td>2-8</td><td>The league's worst winning percentage (.138) and a league-worst -11.9 point differential.</td></tr>
</tbody>
</table>

<h2>Conference Snapshot</h2>
<p>The <strong>Eastern Conference</strong> is bunched up at the top: Boston's 23-8 start gives them a 3-game cushion over Philadelphia and Miami, who are tied for second at 20-11, with Atlanta just one more game back at 18-11. From there the gap widens fast — Detroit sits 5.5 games behind Boston, and by the time you get to the bottom four teams (Charlotte, Brooklyn, Washington, Milwaukee), the East has effectively split into a real playoff tier and a lottery tier.</p>
<p>The <strong>Western Conference</strong> tells a different story. San Antonio's 27-6 record isn't just the league's best — it's a conference lead of a full 3 games over the Lakers, who themselves are only half a game ahead of Houston. From the Lakers down through Dallas at 7th, six teams are within 4 games of each other, which is the tightest cluster in either conference. The bottom five in the West (Suns through Kings) are further back than the East's bottom five, with Sacramento sitting 21 games behind San Antonio.</p>

<h2>Biggest Risers and Fallers This Week</h2>
<ul>
<li><strong>Rising:</strong> Boston Celtics (W11, 10-0 L10) and Memphis Grizzlies (W2, climbing the West) both have momentum backed by real point-differential strength, not just a soft schedule.</li>
<li><strong>Falling:</strong> New York Knicks (L4) and Portland Trail Blazers (L2, 3-7 in their last 10) are the two teams whose recent form looks worse than their season-long record suggests.</li>
<li><strong>Buy-low watch:</strong> Cleveland Cavaliers and Indiana Pacers are both under .500 overall but have the recent form (W3 and 7-3 in their last 10, respectively) of a playoff team.</li>
</ul>

<h2>Standings Battles Worth Watching</h2>
<p>A few spots on the board are close enough that a single week of games could shuffle them: Miami and Philadelphia are tied at 20-11 for the East's No. 2 seed, separated only by the point-differential gap we used to break the tie above; Atlanta and Dallas are tied at 18-11 in the same boat one tier down. In the West, Golden State and Phoenix are tied at 15-15, and Portland and Detroit are tied at 17-13 — any of these four pairs could flip places within a game or two. The East's No. 7-through-10 play-in seeds (Knicks, Cavaliers, Bulls, Pacers) are all within two games of each other, so that order is especially likely to change by the time we update this page next week.</p>

<h2>Who's in the Play-In Picture Right Now?</h2>
<p>The play-in tournament takes the No. 7 through No. 10 seeds in each conference, not the overall power ranking. Based on current conference standings, the play-in picture looks like this:</p>
<ul>
<li><strong>Eastern Conference:</strong> No. 7 New York Knicks, No. 8 Cleveland Cavaliers, No. 9 Chicago Bulls, No. 10 Indiana Pacers.</li>
<li><strong>Western Conference:</strong> No. 7 Denver Nuggets, No. 8 Portland Trail Blazers, No. 9 Oklahoma City Thunder, No. 10 Golden State Warriors.</li>
</ul>
<p>For the full chase to the title rather than just this week's snapshot, see our <a href="/blog/nba-finals-live-stream-how-to-watch-2027">NBA Finals live stream guide</a>.</p>
<!-- AUTO:NBA-POWER-RANKINGS:END -->

<h2>FAQ</h2>
<h3>How often are these NBA Power Rankings updated?</h3>
<p>The table refreshes automatically during the NBA season, so records, streaks, and ranking order follow the latest results.</p>
<h3>What's the difference between power rankings and the standings?</h3>
<p>The standings rank teams within their own conference. These power rankings compare all 30 teams in a single list, using winning percentage first and point differential to break ties.</p>
<h3>How are ties in record broken?</h3>
<p>Teams with the same winning percentage are ordered by point differential, the average margin by which they win or lose.</p>
<h3>How do I watch NBA games live?</h3>
<p>Every game on our schedule is linked from our NBA streams hub. For a full breakdown of which service carries which games this season, see our guide to the <a href="/blog/best-nba-streaming-sites-2026-27-season">best NBA streaming sites</a>, and if you're deciding whether League Pass is worth it for out-of-market games, check our <a href="/blog/nba-league-pass-cost-is-it-worth-it-2026-27">NBA League Pass cost breakdown</a>.</p>

<h2>Why This Page Keeps Changing</h2>
<p>A one-day snapshot of the standings goes stale quickly. This page refreshes automatically during the season, so the rank order, the records, and the risers-and-fallers section move with the results. Bookmark this URL rather than a saved copy: the address stays the same and only the numbers change.</p>`;

const SCHEMA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BlogPosting",
      headline: TITLE,
      description: META_DESCRIPTION,
      url: `https://methstreamsv2.com/blog/${SLUG}`,
      mainEntityOfPage: `https://methstreamsv2.com/blog/${SLUG}`,
      datePublished: "2026-12-26",
      dateModified: "2026-12-26",
      publisher: { "@type": "Organization", name: "Methstreams", url: "https://methstreamsv2.com" },
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How often are these NBA Power Rankings updated?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The table refreshes automatically during the NBA season, so records, streaks, and ranking order follow the latest results.",
          },
        },
        {
          "@type": "Question",
          name: "What's the difference between power rankings and the standings?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The standings rank teams within their own conference. These power rankings compare all 30 teams in a single list, using winning percentage first and point differential to break ties.",
          },
        },
        {
          "@type": "Question",
          name: "How are ties in record broken?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Teams with the same winning percentage are ordered by point differential, the average margin by which they win or lose.",
          },
        },
        {
          "@type": "Question",
          name: "How do I watch NBA games live?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Every game is linked from the site's NBA streams hub, with full breakdowns of which service carries which games and whether NBA League Pass is worth it for out-of-market games.",
          },
        },
      ],
    },
  ],
};

async function main() {
  const data = {
    title: TITLE,
    excerpt: EXCERPT,
    content: CONTENT,
    metaTitle: META_TITLE,
    metaDescription: META_DESCRIPTION,
    schemaJson: JSON.stringify(SCHEMA),
  };

  const article = await prisma.article.upsert({
    where: { site_slug: { site: SITE, slug: SLUG } },
    create: { site: SITE, slug: SLUG, sourceTopic: "(manual)", status: "PUBLISHED", publishedAt: new Date(), ...data },
    update: { status: "PUBLISHED", ...data },
  });

  if (!article.content.includes("<!-- AUTO:NBA-POWER-RANKINGS:START -->") || !article.content.includes("<!-- AUTO:NBA-POWER-RANKINGS:END -->")) {
    throw new Error("Written content is missing the AUTO markers — check the CONTENT template above before trusting this run.");
  }

  console.log(`✅ ${SITE}/${SLUG} (id ${article.id}) — PUBLISHED, content ${article.content.length} chars, markers present.`);
  console.log("NbaStandingsService will refresh the table on its next 10-minute tick.");
}

main()
  .catch((e) => {
    console.error("✗", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import LiveMatchFeed from "@/components/LiveMatchFeed";
import AuthNav from "@/components/AuthNav";

const API_URL = process.env.API_URL || "http://localhost:4000";

type MatchState = {
  currentInnings: number;
  currentRuns: number;
  wickets: number;
  legalBalls: number;
  targetRuns: number | null;
  maxOvers: number;
  nextSeq: number;
  firstInningsRuns: number;
};

type Match = {
  id: string;
  teamA: string;
  teamB: string;
  status: string;
  state: MatchState | null;
};

type Ball = {
  id: string;
  seq: number;
  innings: number;
  overNumber: number;
  deliveryNumber: number;
  totalRuns: number;
  extraType: string;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  batter?: { name: string };
  bowler?: { name: string };
  aiCommentary?: {
    text: string;
    source: string;
    createdAt: string;
    overNumber?: number;
    deliveryNumber?: number;
  } | null;
};

async function getMatches(): Promise<Match[]> {
  try {
    const response = await fetch(`${API_URL}/api/matches`, {
      cache: "no-store",
    });

    if (!response.ok) return [];

    const data = await response.json();
    return data.matches || [];
  } catch (error) {
    console.error("Failed to fetch matches:", error);
    return [];
  }
}

async function getRecentBalls(match: Match): Promise<Ball[]> {
  try {
    const since = Math.max(0, (match.state?.nextSeq ?? 1) - 8);

    const response = await fetch(
      `${API_URL}/api/matches/${match.id}/balls?since=${since}`,
      { cache: "no-store" }
    );

    if (!response.ok) return [];

    const data = await response.json();
    return data.balls || [];
  } catch (error) {
    console.error("Failed to fetch balls:", error);
    return [];
  }
}

function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function shortName(name: string): string {
  return name.length > 3
    ? name.slice(0, 3).toUpperCase()
    : name.toUpperCase();
}

async function HomeContent() {

  await connection();

  const matches = await getMatches();

  const allMatches = await getMatches();

  const liveMatches = allMatches.filter(
    (match) => match.status === "LIVE"
  );

  const featuredMatch = liveMatches[0] || allMatches[0] || null;

  const otherMatches = allMatches.filter(
    (match) => match.id !== featuredMatch?.id
  );

  const recentBalls = featuredMatch
    ? await getRecentBalls(featuredMatch)
    : [];

  const state = featuredMatch?.state ?? null;

  const latestCommentary = [...recentBalls]
    .reverse()
    .find((ball) => ball.aiCommentary?.text)?.aiCommentary ?? null;

  return (
    <main className="site-shell">
      <div className="top-strip">
        <div className="container strip-inner">
          <span>THE GAME. EVERY BALL. EVERY MOMENT.</span>
          <span className="strip-right">
            CRICKET, LIVE AND UNFILTERED
          </span>
        </div>
      </div>

      <header className="navbar">
        <div className="container nav-inner">
          <Link className="brand" href="/">
            <span className="brand-mark">K</span>
            <span>
              krik<span className="brand-accent">buzz</span>
              <small>LIVE</small>
            </span>
          </Link>

          <nav className="nav-links">
            <Link className="active" href="/">
              Home
            </Link>
            <Link href="#matches">Matches</Link>
            <Link href="#commentary">Commentary</Link>
            <Link href="#predictions">Predictions</Link>
          </nav>

          <AuthNav />
        </div>
      </header>

      <section className="container page-content">
        <div className="section-heading">
          <div>
            <div className="eyebrow">
              <span className="live-dot" /> THE LIVE ARENA
            </div>

            <h1>
              Every ball tells <span>a story.</span>
            </h1>

            <p className="muted">
              Your front-row seat to the world of cricket.
            </p>
          </div>

          <div className="date-chip">
            ● {liveMatches.length > 0
              ? "LIVE MATCH CENTRE"
              : "MATCH CENTRE"}
          </div>
        </div>

        {featuredMatch ? (
          <LiveMatchFeed
            matchId={featuredMatch.id}
            teamA={featuredMatch.teamA}
            teamB={featuredMatch.teamB}
            initialStatus={featuredMatch.status}
            initialState={state}
            initialBalls={recentBalls}
            initialCommentary={latestCommentary}
            matchesPanel={
              <section className="panel matches-panel" id="matches">
                <div className="panel-heading">
                  <div>
                    <div className="eyebrow">
                      AROUND THE GROUNDS
                    </div>
                    <h2>Match centre</h2>
                  </div>

                  <a href="#matches" className="text-link">
                    ALL MATCHES ↗
                  </a>
                </div>

                <div className="match-list">
                  {otherMatches.length > 0 ? (
                    otherMatches.slice(0, 5).map((match) => (
                      <Link
                        href={`/matches/${match.id}`}
                        className="match-card"
                        key={match.id}
                      >
                        <div className="match-card-top">
                          <span>INTERNATIONAL CRICKET</span>

                          <span className="mini-live">
                            <i /> {match.status}
                          </span>
                        </div>

                        <div className="match-row">
                          <div className="match-team">
                            <b>
  {shortName(match.teamA)}
  {match.status === "COMPLETED" &&
    match.state &&
    match.state.currentRuns < match.state.firstInningsRuns &&
    <span className="team-winner-trophy">{"\u{1F3C6}"}</span>}
</b>

                            <span>
                              {match.state
                                ? `${match.state.currentRuns}/${match.state.wickets}`
                                : "—"}
                            </span>
                          </div>

                          <span className="versus">VS</span>

                          <div className="match-team right">
                            <b>
  {shortName(match.teamB)}
  {match.status === "COMPLETED" &&
    match.state &&
    match.state.currentRuns > match.state.firstInningsRuns &&
    <span className="team-winner-trophy">{"\u{1F3C6}"}</span>}
</b>

                            <span>
                              {match.status === "COMPLETED"
                                ? "Completed"
                                : "—"}
                            </span>
                          </div>
                        </div>

                        <div className="match-detail">
                          {match.status === "LIVE"
                            ? `Innings ${
                                match.state?.currentInnings ?? "—"
                              } · ${
                                match.state
                                  ? formatOvers(match.state.legalBalls)
                                  : "—"
                              } overs`
                            : match.status}
                        </div>
                      </Link>
                    ))
                  ) : (
                    <p className="muted">
                      No other matches available.
                    </p>
                  )}
                </div>
              </section>
            }
          />
        ) : (
          <>
            <section className="featured-card">
              <div className="match-bottom">
                <strong>
                  No matches available right now.
                </strong>
              </div>
            </section>

            <div className="dashboard-grid">
              <section className="panel matches-panel" id="matches">
                <div className="panel-heading">
                  <div>
                    <div className="eyebrow">
                      AROUND THE GROUNDS
                    </div>
                    <h2>Match centre</h2>
                  </div>
                </div>

                <p className="muted">
                  No other matches available.
                </p>
              </section>
            </div>
          </>
        )}

        <section className="bottom-banner" id="predictions">
          <div className="banner-icon">◎</div>

          <div>
            <span className="eyebrow">
              THINK YOU KNOW CRICKET?
            </span>

            <h2>Predict the over. Beat the crowd.</h2>

            <p>
              Make your call, follow the action and climb the leaderboard.
            </p>
          </div>

          <Link href="/predictions" className="banner-button">
            EXPLORE PREDICTIONS ↗
          </Link>
        </section>

        <footer className="footer">
          <Link className="brand footer-brand" href="/">
            <span className="brand-mark">K</span>
            <span>
              krik<span className="brand-accent">buzz</span>
              <small>LIVE</small>
            </span>
          </Link>

          <span>THE GAME. EVERY BALL. EVERY MOMENT.</span>
          <span>© 2026 KRIKBUZZ LIVE</span>
        </footer>
      </section>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="site-shell">
          <p>Loading live cricket data...</p>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}

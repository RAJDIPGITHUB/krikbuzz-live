import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type Match = {
  id: string;
  teamA: string;
  teamB: string;
  status: string;
  state: {
    currentInnings: number;
    currentRuns: number;
    wickets: number;
    legalBalls: number;
    maxOvers: number;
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
  } catch {
    return [];
  }
}

function formatOvers(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

async function PredictionsContent() {
  await connection();

  const matches = await getMatches();

  const sortedMatches = [...matches].sort((a, b) => {
    if (a.status === "LIVE" && b.status !== "LIVE") return -1;
    if (a.status !== "LIVE" && b.status === "LIVE") return 1;
    return 0;
  });

  const liveCount = matches.filter(
    (match) => match.status === "LIVE"
  ).length;

  return (
    <main className="site-shell">
      <div className="top-strip">
        <div className="container strip-inner">
          <span>READ THE GAME. MAKE YOUR CALL.</span>
          <span className="strip-right">KRIKBUZZ LIVE PREDICTIONS</span>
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
            <Link href="/">Home</Link>
            <Link href="/#matches">Matches</Link>
            <Link href="/predictions" className="active">Predictions</Link>
            <Link href="/login" className="sign-in">Sign in ↗</Link>
          </nav>
        </div>
      </header>

      <section className="container" style={{ paddingTop: "48px", paddingBottom: "64px" }}>
        <div className="eyebrow">THE PREDICTION ARENA</div>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)", marginTop: "12px" }}>
          Predict the <span className="brand-accent">next over.</span>
        </h1>
        <p className="muted" style={{ maxWidth: "620px", marginTop: "12px" }}>
          Read the match, trust your instincts and predict how many runs
          will come in the next over. Earn points and climb the leaderboard.
        </p>

        <div className="match-centre-meta" style={{ marginTop: "28px" }}>
          <span>{liveCount} live matches</span>
          <span>10 points for an exact prediction</span>
          <span>3 points for an adjacent prediction</span>
        </div>

        <div className="panel-heading" style={{ marginTop: "40px" }}>
          <div>
            <div className="eyebrow">CHOOSE YOUR MATCH</div>
            <h2>Available matches</h2>
          </div>
        </div>

        {sortedMatches.length > 0 ? (
          <div className="match-list">
            {sortedMatches.map((match) => {
              const state = match.state;
              const isLive = match.status === "LIVE";

              return (
                <article className="panel match-centre-panel" key={match.id}>
                  <div className="panel-heading">
                    <div>
                      <div className="eyebrow">
                        {isLive ? "LIVE MATCH" : "MATCH"}
                      </div>
                      <h2>{match.teamA} <span className="muted">vs</span> {match.teamB}</h2>
                    </div>
                    <span className="competition">
                      {match.status}
                    </span>
                  </div>

                  {state && (
                    <div className="match-centre-meta">
                      <span>Innings {state.currentInnings}</span>
                      <span>
                        {state.currentRuns}/{state.wickets}
                      </span>
                      <span>
                        Overs {formatOvers(state.legalBalls)}/{state.maxOvers}
                      </span>
                    </div>
                  )}

                  <div style={{ marginTop: "20px" }}>
                    <Link
                      href={`/matches/${encodeURIComponent(match.id)}`}
                      className="sign-in"
                    >
                      {isLive ? "Make your prediction ↗" : "View match ↗"}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <section className="panel match-centre-panel" style={{ marginTop: "20px" }}>
            <h2>No matches available</h2>
            <p className="muted">
              There are currently no matches to display. Check again soon.
            </p>
          </section>
        )}
      </section>
    </main>
  );
}

export default function PredictionsPage() {
  return (
    <Suspense
      fallback={
        <main className="site-shell container" style={{ paddingTop: "60px" }}>
          <p className="muted">Loading predictions...</p>
        </main>
      }
    >
      <PredictionsContent />
    </Suspense>
  );
}
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import MatchCentreLive from "@/components/MatchCentreLive";

const API_URL =
  process.env.API_URL || "http://localhost:4000";

type MatchState = {
  cycleNumber: number;
  currentInnings: number;
  currentRuns: number;
  wickets: number;
  legalBalls: number;
  currentOver: number;
  maxOvers: number;
  targetRuns: number | null;
  firstInningsRuns: number | null;
  nextSeq: number;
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
  cycleNumber: number;
  innings: number;
  overNumber: number;
  deliveryNumber: number;
  batterRuns: number;
  extras: number;
  totalRuns: number;
  extraType: string;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  batter: { name: string; teamName: string };
  bowler: { name: string; teamName: string };
  dismissedPlayer?: { name: string } | null;
  aiCommentary?: {
    text: string;
    source: string;
    createdAt: string;
  } | null;
};

async function getMatch(id: string): Promise<Match | null> {
  try {
    const response = await fetch(`${API_URL}/api/matches`, {
      cache: "no-store",
    });

    if (!response.ok) return null;

    const data = await response.json();

    return (
      (data.matches as Match[]).find((match) => match.id === id) ??
      null
    );
  } catch (error) {
    console.error("Failed to fetch match:", error);
    return null;
  }
}

async function getBalls(match: Match): Promise<Ball[]> {
  try {
    const since = Math.max(
      0,
      (match.state?.nextSeq ?? 1) - 31
    );

    const response = await fetch(
      `${API_URL}/api/matches/${match.id}/balls?since=${since}`,
      { cache: "no-store" }
    );

    if (!response.ok) return [];

    const data = await response.json();

    return (data.balls as Ball[]).filter(
      (ball) =>
        ball.cycleNumber === (match.state?.cycleNumber ?? 1)
    );
  } catch (error) {
    console.error("Failed to fetch match balls:", error);
    return [];
  }
}

function formatOvers(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function getBallLabel(ball: Ball): string {
  if (ball.isWicket) return "W";
  if (ball.extraType === "WIDE") return "Wd";
  if (ball.extraType === "NO_BALL") return "Nb";
  if (ball.totalRuns === 0) return "·";
  return String(ball.totalRuns);
}

async function MatchPageContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const match = await getMatch(id);

  if (!match) {
    notFound();
  }

  const balls = await getBalls(match);
  const state = match.state;

  const currentInningsBalls = balls.filter(
    (ball) => ball.innings === (state?.currentInnings ?? 1)
  );

  const latestCommentary = [...balls]
    .reverse()
    .find((ball) => ball.aiCommentary?.text)?.aiCommentary;

  return (
    <main className="site-shell">
      <div className="top-strip">
        <div className="container strip-inner">
          <span>THE GAME. EVERY BALL. EVERY MOMENT.</span>
          <span>CRICKET, LIVE AND UNFILTERED</span>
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

          <Link href="/" className="sign-in">
            ← BACK TO HOME
          </Link>
        </div>
      </header>

      <section className="container page-content match-centre">
        <div className="section-heading">
          <div>
            <div className="eyebrow">
              <span className="live-dot" /> MATCH CENTRE
            </div>

            <h1>
              {match.teamA} <span>vs</span> {match.teamB}
            </h1>

            <p className="muted">
              Match ID: {match.id}
            </p>
          </div>

          <div className="date-chip">
            {match.status}
          </div>
        </div>

        <MatchCentreLive
          matchId={match.id}
          teamA={match.teamA}
          teamB={match.teamB}
          initialStatus={match.status}
          initialState={state}
          initialBalls={balls}
          initialCommentary={latestCommentary ?? null}
        />
      </section>
    </main>
  );
}

export default function MatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="site-shell">
          <section className="container page-content">
            <p className="muted">Loading match centre...</p>
          </section>
        </main>
      }
    >
      <MatchPageContent params={params} />
    </Suspense>
  );
}
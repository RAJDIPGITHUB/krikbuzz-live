
"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || (API_URL.startsWith("https://") ? API_URL.replace(/^https:/, "wss:") : API_URL.replace(/^http:/, "ws:"));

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
  aiCommentary?: Commentary | null;
};

type Commentary = {
  text: string;
  source: string;
  createdAt?: string;
  overNumber?: number;
  deliveryNumber?: number;
};

type MatchSnapshot = {
  id: string;
  status: string;
  state: MatchState | null;
};

type Props = {
  matchId: string;
  teamA: string;
  teamB: string;
  initialStatus: string;
  initialState: MatchState | null;
  initialBalls: Ball[];
  initialCommentary: Commentary | null;
  matchesPanel: ReactNode;
};

function formatOvers(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function getRunRate(runs: number, balls: number): string {
  if (balls === 0) return "0.00";
  return ((runs * 6) / balls).toFixed(2);
}

function getBallResult(ball: Ball): string {
  if (ball.isWicket) return "W";
  if (ball.extraType === "WIDE") return "Wd";
  if (ball.extraType === "NO_BALL") return "Nb";
  if (ball.totalRuns === 0) return "•";
  return String(ball.totalRuns);
}

function getBallClass(ball: Ball): string {
  if (ball.isWicket) return "wicket";
  if (ball.totalRuns === 4) return "four";
  if (ball.totalRuns === 6) return "six";
  return "run";
}

function shortName(name: string): string {
  return name.length > 3
    ? name.slice(0, 3).toUpperCase()
    : name.toUpperCase();
}

export default function LiveMatchFeed({
  matchId,
  teamA,
  teamB,
  initialStatus,
  initialState,
  initialBalls,
  initialCommentary,
  matchesPanel,
}: Props) {
  const [matchState, setMatchState] =
    useState<MatchState | null>(initialState);

  const [matchStatus, setMatchStatus] = useState(initialStatus);

  const [balls, setBalls] = useState<Ball[]>(initialBalls);

  const [commentary, setCommentary] =
    useState<Commentary | null>(initialCommentary);

  const lastSeqRef = useRef(
    Math.max(
      initialState?.nextSeq ? initialState.nextSeq - 1 : 0,
      ...initialBalls.map((ball) => ball.seq)
    )
  );

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 2000;
    let disposed = false;

    async function refreshMatchState() {
      try {
        const response = await fetch(`${API_URL}/api/matches`, {
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();

        const match = (data.matches as MatchSnapshot[]).find(
          (item) => item.id === matchId
        );

        if (match) {
          setMatchState(match.state);
          setMatchStatus(match.status);
        }
      } catch (error) {
        console.error("Failed to refresh live match state:", error);
      }
    }

    function connect() {
      if (disposed) return;

      const url =
        `${WS_URL.replace(/\/$/, "")}/ws` +
        `?matchId=${encodeURIComponent(matchId)}` +
        `&since=${lastSeqRef.current}`;

      socket = new WebSocket(url);

      socket.onopen = () => {
        reconnectDelay = 2000;
        console.log(`Live feed connected: ${matchId}`);
      };

      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data);

          if (
            event.type === "ball" &&
            event.ball &&
            Number.isSafeInteger(event.seq)
          ) {
            const seq = event.seq as number;

            if (seq <= lastSeqRef.current) return;

            lastSeqRef.current = seq;

            const newBall = event.ball as Ball;

            setBalls((previous) =>
              [...previous, newBall]
                .sort((a, b) => a.seq - b.seq)
                .slice(-8)
            );

            void refreshMatchState();
          }

          if (
            event.type === "commentary" &&
            event.commentary?.text
          ) {
            setCommentary(event.commentary as Commentary);
          }
        } catch (error) {
          console.error("Invalid WebSocket event:", error);
        }
      };

      socket.onclose = () => {
        if (disposed) return;

        console.warn("Live feed disconnected. Reconnecting...");

        reconnectTimer = setTimeout(() => {
          reconnectDelay = Math.min(reconnectDelay * 2, 15000);
          connect();
        }, reconnectDelay);
      };

      socket.onerror = () => {
        socket?.close();
      };
    }

    connect();

    return () => {
      disposed = true;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      socket?.close();
    };
  }, [matchId]);

  const state = matchState;

  const score = state
    ? `${state.currentRuns}/${state.wickets}`
    : "—";

  const overs = state
    ? formatOvers(state.legalBalls)
    : "—";

  const battingTeam = state
    ? state.currentInnings === 1
      ? teamA
      : teamB
    : "";

  const reversedBalls = [...balls].reverse().slice(0, 6);

  return (
    <>
      <section className="featured-card">
        <div className="featured-top">
          <div>
            <span className="live-pill">
              <span className="live-dot" />
              {matchStatus}
            </span>

            <span className="competition">
              {" "}INTERNATIONAL CRICKET · INNINGS{" "}
              {state?.currentInnings ?? "—"}
            </span>
          </div>

          <span className="match-id">
            MATCH CENTRE / {matchId}
          </span>
        </div>

        <div className="teams-score">
          <div className="team-block">
            <div className="team-symbol india">
              {shortName(teamA)}
            </div>

            <div>
              <div className="team-name">{teamA}</div>
              <div className="team-sub">HOME TEAM</div>
            </div>
          </div>

          <div className="score-block">
            <div className="main-score">{score}</div>

            <div className="overs">
              {overs} OVERS
              <span> · </span>
              CRR{" "}
              {state
                ? getRunRate(
                    state.currentRuns,
                    state.legalBalls
                  )
                : "—"}
            </div>

            <div className="innings-label">
              {matchStatus === "LIVE"
                ? `${battingTeam} BATTING`
                : matchStatus}
            </div>
          </div>

          <div className="team-block team-away">
            <div>
              <div className="team-name">{teamB}</div>
              <div className="team-sub">AWAY TEAM</div>
            </div>

            <div className="team-symbol australia">
              {shortName(teamB)}
            </div>
          </div>
        </div>

        <div className="featured-divider" />

        <div className="match-bottom">
          <div className="batter-info">
            <span className="small-label">MATCH DETAILS</span>

            <strong>
              Innings <span>{state?.currentInnings ?? "—"}</span>
            </strong>

            <strong>
              Target <span>{state?.targetRuns ?? "—"}</span>
            </strong>
          </div>

          <div className="current-over">
            <span className="small-label">RECENT BALLS</span>

            <div className="ball-list">
              {reversedBalls.length > 0 ? (
                reversedBalls.map((ball) => (
                  <span
                    className={`ball ${getBallClass(ball)}`}
                    key={ball.seq}
                    title={`Over ${ball.overNumber}, delivery ${ball.deliveryNumber}`}
                  >
                    {getBallResult(ball)}
                  </span>
                ))
              ) : (
                <span>Waiting for deliveries</span>
              )}
            </div>
          </div>

          <Link
            href={`/matches/${matchId}`}
            className="match-button"
          >
            OPEN MATCH CENTRE <span>↗</span>
          </Link>
        </div>
      </section>

      <div className="dashboard-grid">
        {matchesPanel}

        <section className="panel commentary-panel" id="commentary">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">POWERED BY AI</div>
              <h2>AI commentary</h2>
            </div>

            <span className="ai-icon">✳</span>
          </div>

          <div className="commentary-highlight">
            <span className="commentary-tag">
              {commentary
                ? `LATEST UPDATE · ${commentary.overNumber ?? ""}.${commentary.deliveryNumber ?? ""}`
                : "AWAITING COMMENTARY"}
            </span>

            <p>
              {commentary?.text ||
                "Commentary will appear here when the next delivery is recorded."}
            </p>

            <span className="commentary-source">
              KRIKBUZZ AI <span>·</span>{" "}
              {commentary?.source || "LIVE FEED"}
            </span>
          </div>

          <div className="commentary-footer">
            <span>FOLLOW EVERY DELIVERY</span>

            <Link href={`/matches/${matchId}`}>
              VIEW COMMENTARY ↗
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

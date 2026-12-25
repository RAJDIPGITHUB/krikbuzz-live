"use client";

import { useEffect, useRef, useState } from "react";
import PredictionPanel from "./PredictionPanel";
import LeaderboardPanel from "./LeaderboardPanel";
import LiveChat from "./LiveChat";
import AskKrikbuzzAI from "./AskKrikbuzzAI";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || (API_URL.startsWith("https://") ? API_URL.replace(/^https:/, "wss:") : API_URL.replace(/^http:/, "ws:"));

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

type Commentary = {
  text: string;
  source: string;
  createdAt?: string;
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
  batter?: { name: string; teamName: string } | null;
  bowler?: { name: string; teamName: string } | null;
  dismissedPlayer?: { name: string } | null;
  aiCommentary?: Commentary | null;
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
};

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

export default function MatchCentreLive({
  matchId,
  teamA,
  teamB,
  initialStatus,
  initialState,
  initialBalls,
  initialCommentary,
}: Props) {
  const [matchState, setMatchState] =
    useState<MatchState | null>(initialState);

  const [matchStatus, setMatchStatus] = useState(initialStatus);
  const [balls, setBalls] = useState<Ball[]>(initialBalls);

  const [commentary, setCommentary] =
    useState<Commentary | null>(initialCommentary);

  const [boundaryCelebration, setBoundaryCelebration] = useState<{
    type: "FOUR" | "SIX";
    seq: number;
  } | null>(null);

  const boundaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (boundaryTimerRef.current) {
        clearTimeout(boundaryTimerRef.current);
      }
    };
  }, []);

  const lastSeqRef = useRef(
    Math.max(
      initialState?.nextSeq ? initialState.nextSeq - 1 : 0,
      ...initialBalls.map((ball) => ball.seq)
    )
  );

  const cycleRef = useRef(initialState?.cycleNumber ?? 1);

  // Always open the match centre at the top.
  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });

    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }
  }, []);

  useEffect(() => {
    if (matchStatus !== "LIVE") return;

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

        if (!match) return;

        setMatchStatus(match.status);
        setMatchState(match.state);

        if (match.state) {
          const newCycle = match.state.cycleNumber;

          if (newCycle !== cycleRef.current) {
            cycleRef.current = newCycle;
            lastSeqRef.current = match.state.nextSeq - 1;
            setBalls([]);
            setCommentary(null);
          }
        }

        if (match.status !== "LIVE") {
          socket?.close();
        }
      } catch (error) {
        console.error("Failed to refresh match state:", error);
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
        console.log(`Match centre connected: ${matchId}`);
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

const newBall = event.ball as Ball;

if (
  newBall.cycleNumber !== undefined &&
  newBall.cycleNumber !== cycleRef.current
) {
  void refreshMatchState();
  return;
}

lastSeqRef.current = seq;


if (newBall.batterRuns === 4 || newBall.batterRuns === 6) {

              const type = newBall.batterRuns === 4 ? "FOUR" : "SIX";


              setBoundaryCelebration({

                type,

                seq: newBall.seq,

              });


              if (boundaryTimerRef.current) {

                clearTimeout(boundaryTimerRef.current);

              }


              boundaryTimerRef.current = setTimeout(() => {

                setBoundaryCelebration(null);

                boundaryTimerRef.current = null;

              }, 2200);

            }


            setBalls((previous) =>
              [...previous, newBall]
                .filter(
                  (ball) => ball.cycleNumber === cycleRef.current
                )
                .sort((a, b) => a.seq - b.seq)
                .slice(-31)
            );

            if (newBall.aiCommentary?.text) {
              setCommentary(newBall.aiCommentary);
            }

            void refreshMatchState();
          }

          if (
            event.type === "commentary" &&
            event.commentary?.text
          ) {
            setCommentary(event.commentary as Commentary);
          }
        } catch (error) {
          console.error("Invalid match-centre event:", error);
        }
      };

      socket.onclose = () => {
        if (disposed) return;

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
  }, [matchId, matchStatus]);

  const state = matchState;


  const completedResult = (() => {

    if (

      matchStatus !== "COMPLETED" ||

      !state ||

      state.currentInnings !== 2 ||

      state.firstInningsRuns === null

    ) {

      return null;

    }


    if (state.currentRuns > state.firstInningsRuns) {

      return {

        winner: teamB,

        detail: `${10 - state.wickets} wickets remaining`,

        tied: false,

      };

    }


    if (state.currentRuns === state.firstInningsRuns) {

      return { winner: null, detail: "Scores are level", tied: true };

    }


    return {

      winner: teamA,

      detail: `${state.firstInningsRuns - state.currentRuns} runs`,

      tied: false,

    };

  })();
  const currentInningsBalls = balls.filter(
    (ball) => ball.innings === (state?.currentInnings ?? 1)
  );

  return (
    <>
      <section className="featured-card match-scoreboard">
        {completedResult && (
          <div className="match-winner-celebration" role="status">
            <div className="winner-trophy">{"\u{1F3C6}"}</div>
            <span className="winner-eyebrow">
              {completedResult.tied ? "MATCH RESULT" : "MATCH WINNER"}
            </span>
            <strong>
              {completedResult.tied
                ? "MATCH TIED"
                : `${completedResult.winner} WON!`}
            </strong>
            <span className="winner-detail">{completedResult.detail}</span>
          </div>
        )}
        {boundaryCelebration && (
          <div
            key={boundaryCelebration.seq}
            className={`boundary-celebration boundary-${boundaryCelebration.type.toLowerCase()}`}
            role="status"
            aria-live="polite"
          >
            <span className="boundary-celebration-icon">
              {boundaryCelebration.type === "FOUR" ? "🏏" : "🚀"}
            </span>
            <strong>{boundaryCelebration.type}!</strong>
            <span>
              {boundaryCelebration.type === "FOUR" ? "BOUNDARY!" : "MAXIMUM!"}
            </span>
          </div>
        )}
        <div className="featured-top">
          <span className="live-pill">
            {matchStatus === "LIVE" ? (
              <><span className="live-dot" /> LIVE</>
            ) : (
              matchStatus
            )}
          </span>

          <span className="competition">
            INNINGS {state?.currentInnings ?? "—"}
          </span>
        </div>

        {state ? (
          <>
            <div className="match-centre-score">
              <div>
                <span className="match-centre-team">
                  {state.currentInnings === 1 ? teamA : teamB}
                  {completedResult && !completedResult.tied &&
                    completedResult.winner === (state.currentInnings === 1 ? teamA : teamB) &&
                    <span className="team-winner-trophy">{"\u{1F3C6}"}</span>}
                </span>

                <strong>
                  {state.currentRuns}/{state.wickets}
                </strong>

                <span className="muted">
                  Overs {formatOvers(state.legalBalls)} / {state.maxOvers}
                </span>
              </div>

              <div className="match-centre-vs">VS</div>

              <div className="match-centre-opponent">
                <span className="match-centre-team">
                  {state.currentInnings === 1 ? teamB : teamA}
                  {completedResult && !completedResult.tied &&
                    completedResult.winner === (state.currentInnings === 1 ? teamB : teamA) &&
                    <span className="team-winner-trophy">{"\u{1F3C6}"}</span>}
                </span>

                <strong>
                  {state.currentInnings === 1
                    ? "Yet to bat"
                    : state.firstInningsRuns ?? "—"}
                </strong>

                <span className="muted">
                  {state.targetRuns
                    ? `Target: ${state.targetRuns}`
                    : "First innings"}
                </span>
              </div>
            </div>

            <div className="match-centre-meta">
              <span>
                Run rate:{" "}
                {state.legalBalls > 0
                  ? ((state.currentRuns * 6) / state.legalBalls).toFixed(2)
                  : "0.00"}
              </span>

              <span>Wickets: {state.wickets}</span>
              <span>Maximum overs: {state.maxOvers}</span>
            </div>
          </>
        ) : (
          <p className="muted">Scorecard is not available yet.</p>
        )}
      </section>

      <nav className="match-section-nav" aria-label="Match centre sections">
        <a href="#ask-krikbuzz-ai">Ask AI</a>
        <a href="#match-predictions">Predictions</a>
        <a href="#match-leaderboard">Leaderboard</a>
        <a href="#match-live-chat">Live Chat</a>
      </nav>

      <div className="match-centre-grid">
        <section className="panel match-centre-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">BALL BY BALL</div>
              <h2>Recent deliveries</h2>
            </div>
          </div>

          {currentInningsBalls.length > 0 ? (
            <div className="match-centre-balls">
              {currentInningsBalls.slice(-18).map((ball) => (
                <div
                  className={`match-ball ${ball.isWicket ? "wicket" : ""}`}
                  key={ball.id}
                  title={`${ball.batter?.name ?? "Unknown batter"} · ${ball.bowler?.name ?? "Unknown bowler"}`}
                >
                  {getBallLabel(ball)}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">
              No deliveries recorded in this innings yet.
            </p>
          )}
        </section>

        <section className="panel match-centre-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">ARTIFICIAL INTELLIGENCE</div>
              <h2>AI commentary</h2>
            </div>
          </div>

          {commentary ? (
            <>
              <p className="match-centre-commentary">
                {commentary.text}
              </p>
              <span className="muted">
                Source: {commentary.source}
              </span>
            </>
          ) : (
            <p className="muted">
              Waiting for AI commentary...
            </p>
          )}
        </section>
      </div>

      <div id="ask-krikbuzz-ai" className="match-section-anchor">
        <AskKrikbuzzAI matchId={matchId} />
      </div>

      {state && (
        <div id="match-predictions" className="match-section-anchor">
          <PredictionPanel
          matchId={matchId}
          cycleNumber={state.cycleNumber}
          innings={state.currentInnings}
          legalBalls={state.legalBalls}
          maxOvers={state.maxOvers}
          matchStatus={matchStatus}
          />
        </div>
      )}

      <div id="match-leaderboard" className="match-section-anchor">
        <LeaderboardPanel matchId={matchId} />
      </div>

      <div id="match-live-chat" className="match-section-anchor">
        <LiveChat matchId={matchId} />
      </div>
    </>
  );
}

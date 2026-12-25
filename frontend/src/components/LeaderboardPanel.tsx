"use client";

import { useCallback, useEffect, useState } from "react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type LeaderboardEntry = {
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  adjacentHits: number;
  predictions: number;
};

type Props = {
  matchId: string;
};

export default function LeaderboardPanel({ matchId }: Props) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchLeaderboard = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error("Unable to load the leaderboard.");
      }

      const data = await response.json();
      setEntries(data.leaderboard ?? []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading the leaderboard."
      );
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    const initialFetch = setTimeout(() => {
      void fetchLeaderboard();
    }, 0);

    const interval = setInterval(() => {
      void fetchLeaderboard();
    }, 15000);

    return () => {
      clearTimeout(initialFetch);
      clearInterval(interval);
    };
  }, [fetchLeaderboard]);

  return (
    <section className="panel match-centre-panel leaderboard-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">PREDICTION RANKINGS</div>
          <h2>Leaderboard</h2>
        </div>

        <span className="leaderboard-live">Updates every 15s</span>
      </div>

      {loading ? (
        <p className="muted">Loading leaderboard...</p>
      ) : error ? (
        <p className="prediction-error" role="alert">
          {error}
        </p>
      ) : entries.length === 0 ? (
        <p className="muted">
          No predictions yet. Be the first to make your prediction!
        </p>
      ) : (
        <div className="leaderboard-table-wrap">
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Points</th>
                <th>Exact</th>
                <th>Adjacent</th>
                <th>Predictions</th>
              </tr>
            </thead>

            <tbody>
              {entries.map((entry, index) => (
                <tr key={entry.userId}>
                  <td className="leaderboard-rank">
                    {index === 0
                      ? "🥇"
                      : index === 1
                        ? "🥈"
                        : index === 2
                          ? "🥉"
                          : `#${index + 1}`}
                  </td>

                  <td className="leaderboard-player">
                    {entry.name}
                  </td>

                  <td className="leaderboard-points">
                    {entry.points}
                  </td>

                  <td>{entry.exactHits}</td>
                  <td>{entry.adjacentHits}</td>
                  <td>{entry.predictions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
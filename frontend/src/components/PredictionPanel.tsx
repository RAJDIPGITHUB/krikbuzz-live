"use client";

import { useEffect, useState } from "react";
import { getToken } from "@/lib/auth";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type Props = {
  matchId: string;
  cycleNumber: number;
  innings: number;
  legalBalls: number;
  maxOvers: number;
  matchStatus: string;
};

type Bucket = "0-5" | "6-10" | "11+";

const OPTIONS: {
  value: Bucket;
  label: string;
  description: string;
}[] = [
  { value: "0-5", label: "0–5 runs", description: "Low-scoring over" },
  { value: "6-10", label: "6–10 runs", description: "Steady over" },
  { value: "11+", label: "11+ runs", description: "High-scoring over" },
];

export default function PredictionPanel({
  matchId,
  cycleNumber,
  innings,
  legalBalls,
  maxOvers,
  matchStatus,
}: Props) {
  const [selected, setSelected] = useState<Bucket | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  const upcomingOver =
    Math.floor(legalBalls / 6) +
    1 +
    (legalBalls % 6 === 0 ? 0 : 1);

  const canPredict =
    matchStatus === "LIVE" &&
    innings >= 1 &&
    upcomingOver <= maxOvers;

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoggedIn(Boolean(getToken()));
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSelected(null);
      setMessage("");
      setError("");
      setSubmitted(false);
    }, 0);

    return () => clearTimeout(timer);
  }, [cycleNumber, innings, upcomingOver]);

  async function submitPrediction() {
    if (!selected || loading || submitted) return;

    const token = getToken();

    if (!token) {
      setError("Please sign in to submit your prediction.");
      setLoggedIn(false);
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${encodeURIComponent(matchId)}/predictions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            innings,
            over: upcomingOver,
            bucket: selected,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit prediction.");
      }

      setSubmitted(true);
      setMessage("Your prediction has been submitted successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel match-centre-panel prediction-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">MAKE YOUR CALL</div>
          <h2>Over prediction</h2>
        </div>

        <span className="competition">
          {matchStatus === "LIVE" ? "LIVE GAME" : matchStatus}
        </span>
      </div>

      <div className="prediction-target">
        <span className="muted">Predict runs in</span>
        <strong>Over {upcomingOver}</strong>
        <span className="muted">Innings {innings}</span>
      </div>

      <p className="muted prediction-description">
        How many total runs will be scored in this over?
        Choose one range before the first delivery.
      </p>

      <div className="prediction-options">
        {OPTIONS.map((option) => (
          <button
            type="button"
            key={option.value}
            className={`prediction-option ${
              selected === option.value ? "selected" : ""
            }`}
            onClick={() => setSelected(option.value)}
            disabled={!canPredict || submitted || loading}
          >
            <strong>{option.label}</strong>
            <span>{option.description}</span>
          </button>
        ))}
      </div>

      {!loggedIn && (
        <p className="muted">
          Sign in to participate in predictions.
        </p>
      )}

      {error && (
        <p className="prediction-error" role="alert">
          {error}
        </p>
      )}

      {message && (
        <p className="prediction-success" role="status">
          {message}
        </p>
      )}

      {!canPredict && matchStatus === "LIVE" && (
        <p className="muted">
          Predictions are unavailable for this over.
        </p>
      )}

      {matchStatus !== "LIVE" && (
        <p className="muted">
          Predictions are closed because this match is not live.
        </p>
      )}

      <button
        type="button"
        className="prediction-submit"
        onClick={submitPrediction}
        disabled={!selected || !canPredict || loading || submitted}
      >
        {loading
          ? "Submitting..."
          : submitted
            ? "Prediction submitted"
            : "Submit prediction"}
      </button>

      <p className="prediction-scoring">
        Exact prediction: 10 points · Adjacent range: 3 points ·
        Incorrect: 0 points
      </p>
    </section>
  );
}
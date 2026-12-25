"use client";

import { FormEvent, useState } from "react";
import { getToken } from "@/lib/auth";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type ConversationItem = {
  id: number;
  question: string;
  answer: string;
};

type Props = {
  matchId: string;
};

export default function AskKrikbuzzAI({ matchId }: Props) {
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanedQuestion = question.trim();

    if (cleanedQuestion.length < 5) {
      setError("Please enter a question with at least 5 characters.");
      return;
    }

    if (cleanedQuestion.length > 500 || loading) return;

    const token = getToken();

    if (!token) {
      setError("Please sign in to ask Krikbuzz AI a question.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${encodeURIComponent(matchId)}/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ question: cleanedQuestion }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        const message = data.error || "Unable to generate an answer.";

        if (
          response.status === 429 &&
          /quota|temporarily unavailable/i.test(message)
        ) {
          throw new Error(
            "Krikbuzz AI is temporarily unavailable because its AI service has reached its usage limit. Please try again later."
          );
        }

        if (response.status === 429) {
          throw new Error(message);
        }

        if (response.status === 503) {
          throw new Error(
            "Krikbuzz AI is temporarily unavailable. Please try again later."
          );
        }

        if (response.status === 401) {
          throw new Error("Your session has expired. Please sign in again.");
        }

        throw new Error(message);
      }

      if (typeof data.answer !== "string" || !data.answer.trim()) {
        throw new Error("Krikbuzz AI returned an empty answer. Please try again.");
      }

      setConversation((previous) => [
        ...previous,
        {
          id: Date.now(),
          question: cleanedQuestion,
          answer: data.answer,
        },
      ]);

      setQuestion("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to contact Krikbuzz AI. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel match-centre-panel ask-ai-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">ARTIFICIAL INTELLIGENCE</div>
          <h2>Ask Krikbuzz AI</h2>
        </div>
        <span className="ask-ai-label">
          <span className="ask-ai-dot" />
          Match assistant
        </span>
      </div>

      <p className="muted ask-ai-description">
        Ask questions about the score, players, deliveries and match situation.
      </p>

      <div className="ask-ai-conversation" aria-live="polite">
        {conversation.length === 0 ? (
          <div className="ask-ai-empty">
            <div className="ask-ai-sparkle">✦</div>
            <strong>Your cricket assistant</strong>
            <p className="muted">
              Ask a question about this match to get started.
            </p>
            <div className="ask-ai-suggestions">
              <button type="button" onClick={() => setQuestion("What is the match score?")}>
                What is the match score?
              </button>
              <button type="button" onClick={() => setQuestion("What is the current run rate?")}>
                What is the current run rate?
              </button>
              <button type="button" onClick={() => setQuestion("Which innings is being played?")}>
                Which innings is being played?
              </button>
            </div>
          </div>
        ) : (
          conversation.map((item) => (
            <article className="ask-ai-exchange" key={item.id}>
              <div className="ask-ai-question">
                <span className="ask-ai-role">YOU</span>
                <p>{item.question}</p>
              </div>
              <div className="ask-ai-answer">
                <span className="ask-ai-role">KRIKBUZZ AI</span>
                <p>{item.answer}</p>
              </div>
            </article>
          ))
        )}

        {loading && (
          <div className="ask-ai-loading">
            <span className="ask-ai-dot" />
            Krikbuzz AI is thinking...
          </div>
        )}
      </div>

      {error && (
        <div className="ask-ai-error" role="alert">
          <strong>AI assistant unavailable</strong>
          <p>{error}</p>
        </div>
      )}

      {notice && <p className="muted">{notice}</p>}

      <form className="ask-ai-form" onSubmit={askQuestion}>
        <input
          type="text"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask something about this match..."
          maxLength={500}
          minLength={5}
          disabled={loading}
          aria-label="Ask Krikbuzz AI a question"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 5}
        >
          {loading ? "Thinking..." : "Ask AI"}
        </button>
      </form>

      <p className="ask-ai-footer">
        AI answers use available match data. Basic match facts may be answered
        directly; other questions require the AI service.
      </p>
    </section>
  );
}
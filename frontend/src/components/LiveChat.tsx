"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { getToken, getProfile, User } from "@/lib/auth";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL || (API_URL.startsWith("https://") ? API_URL.replace(/^https:/, "wss:") : API_URL.replace(/^http:/, "ws:"));

const DELETE_WINDOW_MS = 5 * 60 * 1000;

type ChatMessage = {
  id: string;
  userId: string;
  matchId: string;
  text: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
  };
};

type Props = {
  matchId: string;
};

export default function LiveChat({ matchId }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/${encodeURIComponent(matchId)}/chat`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load chat.");
      }

      setMessages(data.messages ?? []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load chat."
      );
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    const initialLoad = setTimeout(() => {
      void loadMessages();
    }, 0);

    const token = getToken();

    if (token) {
      getProfile()
        .then(setUser)
        .catch(() => setUser(null));
    }

    return () => {
      clearTimeout(initialLoad);
    };
  }, [loadMessages]);

  // Keep the delete-window calculation out of the render phase.
  useEffect(() => {
    const initialClock = setTimeout(() => {
      setCurrentTime(Date.now());
    }, 0);

    const clockInterval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 10000);

    return () => {
      clearTimeout(initialClock);
      clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelay = 2000;
    let disposed = false;

    function connect() {
      if (disposed) return;

      socket = new WebSocket(
        `${WS_URL.replace(/\/$/, "")}/ws?matchId=${encodeURIComponent(matchId)}&since=0`
      );

      socket.onopen = () => {
        reconnectDelay = 2000;
        setConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === "chat_message" && data.message) {
            const incoming = data.message as ChatMessage;

            setMessages((previous) => {
              if (previous.some((item) => item.id === incoming.id)) {
                return previous;
              }

              return [...previous, incoming].slice(-50);
            });
          }

          if (data.type === "chat_deleted" && data.messageId) {
            setMessages((previous) =>
              previous.filter((item) => item.id !== data.messageId)
            );
          }
        } catch (err) {
          console.error("Invalid chat WebSocket event:", err);
        }
      };

      socket.onclose = () => {
        setConnected(false);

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
  }, [matchId]);

  // Keep automatic scrolling inside the chat message list.
  // Never scroll the entire Match Centre page.
  useEffect(() => {
    const chatContainer = bottomRef.current?.parentElement;

    if (chatContainer) {
      chatContainer.scrollTo({
        top: chatContainer.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = text.trim();
    const token = getToken();

    if (!token) {
      setError("Please sign in to send a message.");
      return;
    }

    if (!trimmed || sending) return;

    setSending(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${encodeURIComponent(matchId)}/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text: trimmed }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to send message.");
      }

      const saved = data.chatMessage as ChatMessage;

      setMessages((previous) => {
        if (previous.some((item) => item.id === saved.id)) {
          return previous;
        }

        return [...previous, saved].slice(-50);
      });

      setText("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setSending(false);
    }
  }

  async function deleteMessage(messageId: string) {
    const token = getToken();

    if (!token) return;

    setError("");

    try {
      const response = await fetch(
        `${API_URL}/api/chat/${encodeURIComponent(messageId)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to delete message.");
      }

      setMessages((previous) =>
        previous.filter((item) => item.id !== messageId)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete message."
      );
    }
  }

  function canDelete(message: ChatMessage) {
    if (!user) return false;

    if (user.role === "ADMIN") return true;

    const messageTime = new Date(message.createdAt).getTime();

    return (
      currentTime > 0 &&
      message.userId === user.id &&
      currentTime - messageTime <= DELETE_WINDOW_MS
    );
  }

  function formatTime(value: string) {
    return new Date(value).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <section className="panel match-centre-panel live-chat-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">SPECTATOR COMMUNITY</div>
          <h2>Live match chat</h2>
        </div>

        <span className={`chat-connection ${connected ? "online" : ""}`}>
          <span className="chat-connection-dot" />
          {connected ? "Connected" : "Connecting"}
        </span>
      </div>

      <div className="chat-messages">
        {loading ? (
          <p className="muted">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="muted chat-empty">
            No messages yet. Start the conversation!
          </p>
        ) : (
          messages.map((message) => (
            <article className="chat-message" key={message.id}>
              <div className="chat-message-content">
                <div className="chat-message-meta">
                  <strong>{message.user?.name ?? "Fan"}</strong>
                  <time>{formatTime(message.createdAt)}</time>
                </div>

                <p>{message.text}</p>
              </div>

              {canDelete(message) && (
                <button
                  type="button"
                  className="chat-delete-button"
                  onClick={() => void deleteMessage(message.id)}
                  aria-label="Delete message"
                  title="Delete message"
                >
                  Delete
                </button>
              )}
            </article>
          ))
        )}

        <div ref={bottomRef} />
      </div>

      {error && (
        <p className="prediction-error chat-error" role="alert">
          {error}
        </p>
      )}

      {user ? (
        <form className="chat-form" onSubmit={sendMessage}>
          <input
            type="text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Share your thoughts about the match..."
            maxLength={500}
            disabled={sending}
            aria-label="Chat message"
          />

          <button
            type="submit"
            className="chat-send-button"
            disabled={!text.trim() || sending}
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </form>
      ) : (
        <p className="muted chat-signin">
          Sign in to join the conversation.
        </p>
      )}

      <p className="chat-footer">
        Keep it respectful. Messages are checked by our moderation system.
      </p>
    </section>
  );
}
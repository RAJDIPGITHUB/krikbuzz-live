
import { WebSocket, WebSocketServer } from "ws";
import { Server, IncomingMessage } from "http";
import { URL } from "url";
import { prisma } from "../config/database";

interface BallEvent {
  type: "ball";
  seq: number;
  ball: unknown;
}

interface ChatEvent {
  type: "chat_message" | "chat_deleted";
  message?: unknown;
  messageId?: string;
}

interface CommentaryEvent {
  type: "commentary";
  commentary: unknown;
}

interface ClientState {
  matchId: string;
  lastSeq: number;
  replaying: boolean;
  pending: BallEvent[];
}

const clients = new Map<WebSocket, ClientState>();

let wss: WebSocketServer;

function sendEvent(
  ws: WebSocket,
  event: BallEvent | ChatEvent | CommentaryEvent
): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(event));
  }
}

export function broadcastBall(
  matchId: string,
  ball: unknown,
  seq: number
): void {
  const event: BallEvent = {
    type: "ball",
    seq,
    ball,
  };

  for (const [ws, state] of clients.entries()) {
    if (state.matchId !== matchId) continue;

    if (state.replaying) {
      state.pending.push(event);
      continue;
    }

    if (seq > state.lastSeq) {
      sendEvent(ws, event);
      state.lastSeq = seq;
    }
  }
}

export function broadcastChat(
  matchId: string,
  event: ChatEvent
): void {
  for (const [ws, state] of clients.entries()) {
    if (state.matchId !== matchId) continue;
    sendEvent(ws, event);
  }
}

export function broadcastCommentary(
  matchId: string,
  commentary: unknown
): void {
  const event: CommentaryEvent = {
    type: "commentary",
    commentary,
  };

  for (const [ws, state] of clients.entries()) {
    if (state.matchId !== matchId) continue;
    sendEvent(ws, event);
  }
}

async function replayBalls(
  ws: WebSocket,
  state: ClientState,
  since: number
): Promise<void> {
  try {
    const balls = await prisma.ball.findMany({
      where: {
        matchId: state.matchId,
        seq: { gt: since },
      },
      include: {
        batter: true,
        bowler: true,
        dismissedPlayer: true,
      },
      orderBy: {
        seq: "asc",
      },
    });

    if (ws.readyState !== WebSocket.OPEN) return;

    for (const ball of balls) {
      if (ball.seq > state.lastSeq) {
        sendEvent(ws, {
          type: "ball",
          seq: ball.seq,
          ball,
        });

        state.lastSeq = ball.seq;
      }
    }

    state.pending.sort((a, b) => a.seq - b.seq);

    for (const event of state.pending) {
      if (event.seq > state.lastSeq) {
        sendEvent(ws, event);
        state.lastSeq = event.seq;
      }
    }

    state.pending = [];
    state.replaying = false;
  } catch (error) {
    console.error("WebSocket replay error:", error);

    if (ws.readyState === WebSocket.OPEN) {
      ws.close(1011, "Replay failed");
    }
  }
}

export function initializeWebSocket(server: Server): void {
  wss = new WebSocketServer({ noServer: true });

  server.on(
    "upgrade",
    (request: IncomingMessage, socket, head) => {
      const url = new URL(
        request.url || "/",
        `http://${request.headers.host || "localhost"}`
      );

      if (url.pathname !== "/ws") {
        socket.destroy();
        return;
      }

      const matchId = url.searchParams.get("matchId");
      const sinceParam = url.searchParams.get("since") ?? "0";
      const since = Number(sinceParam);

      if (
        !matchId ||
        !Number.isSafeInteger(since) ||
        since < 0
      ) {
        socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
        const state: ClientState = {
          matchId,
          lastSeq: since,
          replaying: true,
          pending: [],
        };

        clients.set(ws, state);

        console.log(
          `WebSocket connected: ${matchId}, since=${since}`
        );

        void replayBalls(ws, state, since);

        ws.on("close", () => {
          clients.delete(ws);
          console.log(`WebSocket disconnected: ${matchId}`);
        });

        ws.on("error", (error: Error) => {
          console.error("WebSocket client error:", error);
          clients.delete(ws);
        });
      });
    }
  );

  console.log("WebSocket hub initialized at /ws");
}

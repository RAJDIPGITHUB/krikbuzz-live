
const WebSocket = require("ws");

const API = "http://localhost:4000";
const WS_URL = "ws://localhost:4000/ws";

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function getLatestSeq() {
  const response = await fetch(`${API}/api/matches`);

  if (!response.ok) {
    throw new Error(`API returned ${response.status}`);
  }

  const data = await response.json();
  const match = data.matches.find((item) => item.id === "demo");

  if (!match) {
    throw new Error("Demo match not found");
  }

  return match.state.nextSeq - 1;
}

function connect(since, requiredBalls) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `${WS_URL}?matchId=demo&since=${since}`
    );

    const balls = [];
    let settled = false;

    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        ws.close();
        reject(new Error("Timed out waiting for ball events"));
      }
    }, 20000);

    ws.on("open", () => {
      console.log(`Connected with since=${since}`);
    });

    ws.on("message", (raw) => {
      const event = JSON.parse(raw.toString());

      if (event.type !== "ball") return;

      balls.push(event.seq);

      console.log(
        `Received ball seq=${event.seq}, innings=${event.ball.innings}`
      );

      if (balls.length >= requiredBalls && !settled) {
        settled = true;
        clearTimeout(timeout);

        ws.close();
        resolve(balls);
      }
    });

    ws.on("error", (error) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(error);
      }
    });
  });
}

async function main() {
  console.log("\n--- WEBSOCKET RECONNECTION TEST ---\n");

  let lastSeq = await getLatestSeq();

  console.log(`Starting from latest seq=${lastSeq}`);

  // Receive two live balls.
  const firstConnection = await connect(lastSeq, 2);

  lastSeq = firstConnection[firstConnection.length - 1];

  console.log("\nFirst connection closed.");
  console.log(`Last received sequence=${lastSeq}`);

  // Simulate network disconnection.
  console.log("\nSimulating 7-second network interruption...");
  await sleep(7000);

  // Reconnect and request missed balls.
  console.log("\nReconnecting...");

  const replayedBalls = await connect(lastSeq, 2);

  console.log("\n--- REPLAY VERIFICATION ---");

  console.log("Received after reconnect:", replayedBalls);

  const expected = replayedBalls.map((_, index) => lastSeq + index + 1);

  const correct =
    JSON.stringify(replayedBalls) === JSON.stringify(expected);

  console.log("Expected:", expected);
  console.log("Sequences continuous:", correct);

  if (!correct) {
    throw new Error("Replay contains missing, duplicate, or out-of-order sequences");
  }

  console.log("\nSUCCESS: WebSocket replay test passed.");
}

main().catch((error) => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});

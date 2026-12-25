const WebSocket = require("ws");

const URL = "ws://localhost:4000/ws";
const MATCH_ID = "demo";

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function connect(since, requiredBalls, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `${URL}?matchId=${MATCH_ID}&since=${since}`
    );

    const received = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      ws.close();
      reject(new Error(`Timed out. Received ${received.length} balls.`));
    }, timeoutMs);

    ws.on("message", data => {
      try {
        const event = JSON.parse(data.toString());

        if (event.type === "ball") {
          received.push(event.seq);
          console.log("Received ball:", event.seq);

          if (received.length >= requiredBalls && !settled) {
            settled = true;
            clearTimeout(timer);
            resolve({ ws, received });
          }
        }
      } catch (error) {
        console.error("Invalid event:", error.message);
      }
    });

    ws.on("error", error => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(error);
      }
    });

    ws.on("close", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error("Socket closed before receiving enough balls."));
      }
    });
  });
}

(async () => {
  let first;

  try {
    console.log("Connecting from sequence 8415...");

    first = await connect(8415, 1);

    const lastSeq = first.received[first.received.length - 1];

    console.log("\nDisconnecting at sequence:", lastSeq);
    first.ws.close();

    await sleep(8000);

    console.log("\nReconnecting from sequence:", lastSeq);

    const second = await connect(lastSeq, 2);

    second.ws.close();

    const sequences = second.received;
    const gapless = sequences.every(
      (seq, index) => index === 0 || seq === sequences[index - 1] + 1
    );

    console.log("\n===== RECONNECT TEST RESULT =====");
    console.log("Last sequence before disconnect:", lastSeq);
    console.log("Replayed sequences:", sequences.join(", "));
    console.log("Ascending and gapless:", gapless);
    console.log("Duplicates:", new Set(sequences).size !== sequences.length);

    if (!gapless || new Set(sequences).size !== sequences.length) {
      process.exitCode = 1;
    } else {
      console.log("Reconnect replay test PASSED.");
    }
  } catch (error) {
    if (first?.ws) first.ws.close();
    console.error("\nReconnect test failed:", error.message);
    process.exitCode = 1;
  }
})();

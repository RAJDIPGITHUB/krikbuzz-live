
const WebSocket = require("ws");

async function main() {
  const response = await fetch("http://localhost:4000/api/matches");
  const data = await response.json();
  const match = data.matches.find((item) => item.id === "demo");

  if (!match) throw new Error("Demo match not found");

  const latest = match.state.nextSeq - 1;
  const since = latest - 5;

  if (since < 0) throw new Error("Not enough balls for this test");

  console.log(`Latest sequence: ${latest}`);
  console.log(`Reconnecting from: ${since}`);

  const expected = Array.from(
    { length: 5 },
    (_, index) => since + index + 1
  );

  const received = [];

  await new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `ws://localhost:4000/ws?matchId=demo&since=${since}`
    );

    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error("Replay timed out"));
    }, 15000);

    ws.on("message", (raw) => {
      const event = JSON.parse(raw.toString());

      if (event.type !== "ball") return;

      received.push(event.seq);
      console.log(`Received: ${event.seq}`);

      if (received.length === 5) {
        clearTimeout(timeout);
        ws.close();
        resolve();
      }
    });

    ws.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });

  console.log("\nExpected:", expected);
  console.log("Received:", received);

  if (JSON.stringify(expected) !== JSON.stringify(received)) {
    throw new Error("Historical replay verification failed");
  }

  console.log("\nSUCCESS: Historical replay passed.");
}

main().catch((error) => {
  console.error("FAILED:", error.message);
  process.exitCode = 1;
});

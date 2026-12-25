const WebSocket = require("ws");

const CLIENT_COUNT = 50;
const DURATION_MS = 20000;
const MATCH_ID = process.argv[2] || "demo";
const API_URL = "http://localhost:4000";
const WS_URL = "ws://localhost:4000/ws";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  console.log("Fetching current match sequence...");

  const response = await fetch(`${API_URL}/api/matches`);

  if (!response.ok) {
    throw new Error(`Match API returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const match = (data.matches || []).find(m => m.id === MATCH_ID);

  if (!match || !match.state) {
    throw new Error(`Match "${MATCH_ID}" or its state was not found.`);
  }

  const since = Math.max(0, match.state.nextSeq - 1);

  console.log("======================================");
  console.log("KRIKBUZZ LIVE - LIVE FAN-OUT TEST");
  console.log("======================================");
  console.log(`Match: ${MATCH_ID}`);
  console.log(`Starting sequence: ${since}`);
  console.log(`Clients: ${CLIENT_COUNT}`);
  console.log(`Duration: ${DURATION_MS / 1000}s`);
  console.log("");

  const clients = [];

  for (let i = 0; i < CLIENT_COUNT; i++) {
    const client = {
      id: i + 1,
      ws: null,
      connected: false,
      sequences: [],
      errors: 0
    };

    clients.push(client);

    const url =
      `${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=${since}`;

    client.ws = new WebSocket(url);

    client.ws.on("open", () => {
      client.connected = true;
    });

    client.ws.on("message", raw => {
      try {
        const event = JSON.parse(raw.toString());

        if (event.type === "ball" &&
            Number.isSafeInteger(event.seq) &&
            event.seq > since) {
          client.sequences.push(event.seq);
        }
      } catch {
        client.errors++;
      }
    });

    client.ws.on("error", () => {
      client.errors++;
    });
  }

  const connectionDeadline = Date.now() + 15000;

  while (
    clients.some(c => !c.connected) &&
    Date.now() < connectionDeadline
  ) {
    await sleep(100);
  }

  const connected = clients.filter(c => c.connected).length;

  console.log(`Connected: ${connected}/${CLIENT_COUNT}`);

  if (connected !== CLIENT_COUNT) {
    throw new Error("Not all clients connected. Test aborted.");
  }

  console.log("All clients connected. Measuring live events...");
  await sleep(DURATION_MS);

  const sets = clients.map(c =>
    [...new Set(c.sequences)].sort((a, b) => a - b)
  );

  const reference = JSON.stringify(sets[0]);
  const matchingClients = sets.filter(
    s => JSON.stringify(s) === reference
  ).length;

  const duplicateDeliveries = clients.reduce(
    (sum, c) => sum + c.sequences.length -
      new Set(c.sequences).size,
    0
  );

  const totalEvents = clients.reduce(
    (sum, c) => sum + c.sequences.length,
    0
  );

  const allSequences = [...new Set(sets.flat())]
    .sort((a, b) => a - b);

  console.log("");
  console.log("============= RESULTS =============");
  console.log(`Connected clients: ${connected}/${CLIENT_COUNT}`);
  console.log(`Total received events: ${totalEvents}`);
  console.log(`Unique live sequences: ${allSequences.length}`);
  console.log(`Duplicate deliveries: ${duplicateDeliveries}`);
  console.log(`Clients with identical sequences: ${matchingClients}/${CLIENT_COUNT}`);
  console.log(`Sequence range: ${
    allSequences.length
      ? `${allSequences[0]} - ${allSequences[allSequences.length - 1]}`
      : "No live events"
  }`);

  console.log("");
  console.log("Per-client results:");

  for (const c of clients) {
    console.log(
      `Client ${String(c.id).padStart(2, "0")}: ` +
      `${c.sequences.length} events, ${c.errors} errors`
    );
  }

  const passed =
    allSequences.length > 0 &&
    matchingClients === CLIENT_COUNT &&
    duplicateDeliveries === 0 &&
    clients.every(c => c.errors === 0);

  console.log("");
  if (allSequences.length === 0) {
    console.log("RESULT: INCONCLUSIVE - no live ball events received.");
    console.log("Check that the match simulator is running.");
  } else {
    console.log(passed ? "RESULT: PASS" : "RESULT: NEEDS INVESTIGATION");
  }
  console.log("===================================");

  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.close();
  }

  process.exitCode = allSequences.length === 0 ? 2 : passed ? 0 : 1;
}

main().catch(error => {
  console.error("Test failed:", error.message);
  process.exitCode = 1;
});
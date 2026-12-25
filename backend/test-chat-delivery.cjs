const WebSocket = require("ws");

const API = "http://localhost:4000";
const MATCH_ID = "demo";
const token = process.env.KRIKBUZZ_TEST_TOKEN;

if (!token) {
  console.error("Missing local authentication token.");
  process.exit(1);
}

const headers = {
  "Content-Type": "application/json",
  "Authorization": `Bearer ${token}`
};

function waitForChatMessage(ws, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Timed out waiting for chat_message WebSocket event."));
    }, timeoutMs);

    ws.on("message", (raw) => {
      try {
        const event = JSON.parse(raw.toString());

        if (event.type === "chat_message") {
          clearTimeout(timer);
          resolve(event);
        }
      } catch {}
    });
  });
}

async function main() {
  const ws = new WebSocket(
    `ws://localhost:4000/ws?matchId=${MATCH_ID}&since=0`
  );

  try {
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
      setTimeout(() => reject(new Error("WebSocket connection timed out.")), 10000);
    });

    console.log("WebSocket connected.");

    const uniqueText = `Krikbuzz delivery verification ${Date.now()}`;
    const eventPromise = waitForChatMessage(ws);

    const acceptedResponse = await fetch(
      `${API}/api/matches/${MATCH_ID}/chat`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ text: uniqueText })
      }
    );

    const acceptedBody = await acceptedResponse.json();

    console.log("Accepted-message HTTP status:", acceptedResponse.status);

    if (acceptedResponse.status !== 201) {
      console.log("Accepted-message response:", acceptedBody);
      throw new Error("Expected HTTP 201 for a valid message.");
    }

    const event = await eventPromise;
    const responseMessage =
      acceptedBody.chatMessage || acceptedBody.message || acceptedBody;

    const responseId = responseMessage.id;
    const eventId = event.message?.id;

    console.log("HTTP message ID:", responseId || "(not found)");
    console.log("WebSocket message ID:", eventId || "(not found)");

    if (!responseId || !eventId || responseId !== eventId) {
      throw new Error("HTTP and WebSocket message IDs do not match.");
    }

    console.log("PASS: saved message was delivered to the WebSocket client.");

    const blockedResponse = await fetch(
      `${API}/api/matches/${MATCH_ID}/chat`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          text: `abusiveword1 moderation test ${Date.now()}`
        })
      }
    );

    console.log("Blocked-message HTTP status:", blockedResponse.status);

    if (blockedResponse.status !== 422) {
      console.log("Moderation response:", await blockedResponse.text());
      throw new Error("Expected HTTP 422 for the moderation sentinel.");
    }

    console.log("PASS: moderation sentinel was rejected.");
    console.log("RESULT: CHAT DELIVERY AND LOCAL MODERATION PASS.");
    console.log("Note: the valid test message remains in chat history.");

  } finally {
    ws.close();
  }
}

main().catch((error) => {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
});
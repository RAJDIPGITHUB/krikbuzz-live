
const WebSocket = require("ws");

const since = process.argv[2] || "0";

const ws = new WebSocket(
  `ws://localhost:4000/ws?matchId=demo&since=${since}`
);

ws.on("open", () => {
  console.log("WebSocket connected successfully.");
  console.log("Listening for chat messages...");
});

ws.on("message", (data) => {
  try {
    const event = JSON.parse(data.toString());

    if (event.type === "chat_message") {
      console.log("\nNEW CHAT MESSAGE RECEIVED:");
      console.log(JSON.stringify(event.message, null, 2));
    }

    if (event.type === "chat_deleted") {
      console.log("\nCHAT MESSAGE DELETED:", event.messageId);
    }
  } catch (error) {
    console.error("Invalid WebSocket event:", error);
  }
});

ws.on("error", (error) => {
  console.error("WebSocket error:", error.message);
});

ws.on("close", () => {
  console.log("WebSocket disconnected.");
});

setTimeout(() => {
  ws.close();
  process.exit(0);
}, 30000);

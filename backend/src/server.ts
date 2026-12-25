
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createServer } from "http";

import chatRoutes from "./routes/chatRoutes";
import matchRoutes from "./routes/matchRoutes";
import authRoutes from "./routes/authRoutes";
import adminRoutes from "./routes/adminRoutes";
import { connectDatabase } from "./config/database";
import { connectRedis } from "./config/redis";
import { initializeWebSocket } from "./websocket/socketHub";
import { startCricketSimulator } from "./simulator/cricketSimulator";


const app = express();

const PORT = Number(process.env.PORT) || 4000;

// Middleware
app.use(helmet());

const allowedOrigins = (
  process.env.FRONTEND_URLS || "http://localhost:3000"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true
  })
);

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api", chatRoutes);

// Health check API
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok"
  });
});

// Root API
app.get("/", (_req, res) => {
  res.status(200).json({
    message: "Welcome to Krikbuzz Live API",
    version: "1.0.0"
  });
});

// Start backend
async function startServer() {
  try {
    // Connect to PostgreSQL
    await connectDatabase();

    // Connect to Redis
    await connectRedis();

    // Create one HTTP server for Express and WebSocket
    const httpServer = createServer(app);

    // Initialize WebSocket endpoint
    initializeWebSocket(httpServer);

    // Start HTTP server (ONLY ONE LISTENER)
    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log("--------------------------------");
      console.log("Krikbuzz Live Backend Started");
      console.log(`Server: http://localhost:${PORT}`);
      console.log("--------------------------------");
    });

    // Start cricket simulator
    // Start cricket simulator unless explicitly disabled.
    if (process.env.ENABLE_SIMULATOR !== "false") {
        startCricketSimulator();
    } else {
      console.log("Cricket simulator disabled by configuration.");
    }

  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
}

startServer();

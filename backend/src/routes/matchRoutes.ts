import { Router } from "express";

import {
  getMatches,
  submitPrediction,
  getLeaderboard,
} from "../controllers/predictionController";

import { askMatch } from "../controllers/aiController";
import { getBallsSince } from "../controllers/ballController";
import { simulateMatch } from "../controllers/simulationController";

import {
  authenticateToken,
  requireAdmin,
} from "../middleware/authMiddleware";

const router = Router();

router.get("/", getMatches);

// Ball-by-ball replay API
router.get("/:id/balls", getBallsSince);

// Admin-only manual simulation
router.post(
  "/:id/simulate",
  authenticateToken,
  requireAdmin,
  simulateMatch
);

// AI Cricket Q&A
router.post(
  "/:id/ask",
  authenticateToken,
  askMatch
);

// Predictions
router.post(
  "/:id/predictions",
  authenticateToken,
  submitPrediction
);

// Leaderboard
router.get("/:id/leaderboard", getLeaderboard);

export default router;
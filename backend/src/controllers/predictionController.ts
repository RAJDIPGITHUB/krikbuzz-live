import { Request, Response } from "express";
import { PredictionBucket } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/database";
import { createOverPrediction } from "../services/predictionService";

const predictionSchema = z.object({
  innings: z.number().int().min(1),
  over: z.number().int().min(1),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

const bucketMap: Record<string, PredictionBucket> = {
  "0-5": "ZERO_TO_FIVE",
  "6-10": "SIX_TO_TEN",
  "11+": "ELEVEN_PLUS",
};

function getMatchId(req: Request): string {
  const id = req.params.id;

  if (typeof id !== "string" || id.length === 0) {
    throw new Error("INVALID_MATCH_ID");
  }

  return id;
}

export async function getMatches(_req: Request, res: Response) {
  try {
    const matches = await prisma.match.findMany({
      include: { state: true },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({ matches });
  } catch (error) {
    console.error("Get matches error:", error);
    return res.status(500).json({ error: "Could not fetch matches" });
  }
}

export async function submitPrediction(req: Request, res: Response) {
  try {
    const matchId = getMatchId(req);
    const parsed = predictionSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid prediction data",
        details: parsed.error.flatten(),
      });
    }

    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { innings, over, bucket } = parsed.data;

    const prediction = await createOverPrediction(
      req.user.userId,
      matchId,
      innings,
      over,
      bucketMap[bucket]
    );

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "INVALID_MATCH_ID") {
        return res.status(400).json({ error: "Invalid match ID" });
      }

      const errors: Record<string, { status: number; message: string }> = {
        MATCH_NOT_LIVE: {
          status: 409,
          message: "Predictions are only allowed for live matches",
        },
        MATCH_NOT_FOUND: { status: 404, message: "Match not found" },
        INVALID_INNINGS: { status: 409, message: "Invalid innings" },
        NOT_UPCOMING_OVER: {
          status: 409,
          message: "You can only predict an upcoming over",
        },
        OVER_ALREADY_STARTED: {
          status: 409,
          message: "Predictions are locked because this over has started",
        },
        PREDICTION_ALREADY_EXISTS: {
          status: 409,
          message: "You have already predicted this over",
        },
      };

      const knownError = errors[error.message];

      if (knownError) {
        return res.status(knownError.status).json({
          error: knownError.message,
        });
      }

      console.error("Prediction submission error:", error);
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      const prismaError = error as { code?: string };

      if (prismaError.code === "P2002") {
        return res.status(409).json({
          error: "You have already predicted this over",
        });
      }

      if (prismaError.code === "P2034") {
        return res.status(409).json({
          error: "Prediction conflict. Please try again",
        });
      }
    }

    return res.status(500).json({ error: "Could not submit prediction" });
  }
}

export async function getLeaderboard(req: Request, res: Response) {
  try {
    const matchId = getMatchId(req);

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      return res.status(404).json({ error: "Match not found" });
    }

    const predictions = await prisma.prediction.findMany({
      where: { matchId },
      include: {
        user: {
          select: { id: true, name: true },
        },
      },
    });

    const leaderboardMap = new Map<
      string,
      {
        userId: string;
        name: string;
        points: number;
        exactHits: number;
        adjacentHits: number;
        predictions: number;
      }
    >();

    for (const prediction of predictions) {
      const userId = prediction.user.id;

      const current = leaderboardMap.get(userId) ?? {
        userId,
        name: prediction.user.name,
        points: 0,
        exactHits: 0,
        adjacentHits: 0,
        predictions: 0,
      };

      current.points += prediction.points;
      current.predictions += 1;

      if (prediction.scoredAt !== null) {
        if (prediction.points === 10) {
          current.exactHits++;
        } else if (prediction.points === 3) {
          current.adjacentHits++;
        }
      }

      leaderboardMap.set(userId, current);
    }

    const leaderboard = Array.from(leaderboardMap.values()).sort(
      (a, b) =>
        b.points - a.points ||
        b.exactHits - a.exactHits ||
        a.name.localeCompare(b.name)
    );

    return res.status(200).json({ matchId, leaderboard });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_MATCH_ID") {
      return res.status(400).json({ error: "Invalid match ID" });
    }

    console.error("Leaderboard error:", error);

    return res.status(500).json({ error: "Could not fetch leaderboard" });
  }
}

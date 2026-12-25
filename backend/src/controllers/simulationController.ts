import { Request, Response } from "express";
import { prisma } from "../config/database";
import { simulateBall } from "../simulator/cricketSimulator";

export async function simulateMatch(req: Request, res: Response) {
  try {
    const matchId = req.params.id;

    if (typeof matchId !== "string" || matchId.trim().length === 0) {
      return res.status(400).json({
        error: "Invalid match ID."
      });
    }

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: {
        id: true,
        status: true,
        state: {
          select: {
            matchId: true
          }
        }
      }
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found."
      });
    }

    if (!match.state) {
      return res.status(409).json({
        error: "Match state is not initialized."
      });
    }

    if (match.status !== "LIVE") {
      return res.status(409).json({
        error: "Only live matches can be simulated."
      });
    }

    const result = await simulateBall(matchId);

    if (!result) {
      return res.status(409).json({
        error: "Simulation could not run. The match may already be processing a delivery or may have reached its innings limit."
      });
    }

    return res.status(200).json({
      message: "Delivery simulated successfully.",
      matchId,
      ball: {
        id: result.ball.id,
        seq: result.ball.seq,
        innings: result.ball.innings,
        overNumber: result.ball.overNumber,
        deliveryNumber: result.deliveryNumber,
        batterRuns: result.ball.batterRuns,
        totalRuns: result.ball.totalRuns,
        extras: result.ball.extras,
        isWicket: result.ball.isWicket,
        wicketType: result.ball.wicketType
      },
      score: {
        runs: result.currentRuns,
        wickets: result.currentWickets,
        legalBalls: result.legalBalls
      },
      inningsEnded: result.inningsEnded
    });
  } catch (error) {
    console.error("Manual match simulation failed:", error);

    return res.status(500).json({
      error: "Could not simulate delivery."
    });
  }
}
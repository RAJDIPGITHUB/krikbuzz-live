
import { Request, Response } from "express";
import { prisma } from "../config/database";

export async function getBallsSince(
  req: Request,
  res: Response
) {
  const matchId = req.params.id;
  const sinceParam = req.query.since;

  if (typeof matchId !== "string" || !matchId.trim()) {
    res.status(400).json({
      error: "Invalid match ID.",
    });
    return;
  }

  // Default to sequence 0 when since is not provided.
  const since =
    sinceParam === undefined ? 0 :
    typeof sinceParam === "string" ? Number(sinceParam) :
    NaN;

  if (
    !Number.isSafeInteger(since) ||
    since < 0
  ) {
    res.status(400).json({
      error: "The since parameter must be a non-negative integer.",
    });
    return;
  }

  try {
    // Verify that the match exists.
    const match = await prisma.match.findUnique({
      where: {
        id: matchId,
      },
      select: {
        id: true,
      },
    });

    if (!match) {
      res.status(404).json({
        error: "Match not found.",
      });
      return;
    }

    // Retrieve every delivery after the requested sequence.
    const balls = await prisma.ball.findMany({
      where: {
        matchId,
        seq: {
          gt: since,
        },
      },
      include: {
        batter: {
          select: {
            id: true,
            name: true,
            teamName: true,
          },
        },
        bowler: {
          select: {
            id: true,
            name: true,
            teamName: true,
          },
        },
        dismissedPlayer: {
          select: {
            id: true,
            name: true,
            teamName: true,
          },
        },
        aiCommentary: {
          select: {
            text: true,
            source: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        seq: "asc",
      },
    });

    res.status(200).json({
      matchId,
      since,
      count: balls.length,
      balls,
    });
  } catch (error) {
    console.error("Failed to retrieve ball history:", error);

    res.status(500).json({
      error: "Unable to retrieve ball history.",
    });
  }
}

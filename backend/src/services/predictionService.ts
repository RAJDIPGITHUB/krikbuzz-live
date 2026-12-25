
import { Prisma, PredictionBucket } from "@prisma/client";
import { prisma } from "../config/database";

const bucketIndex: Record<PredictionBucket, number> = {
  ZERO_TO_FIVE: 0,
  SIX_TO_TEN: 1,
  ELEVEN_PLUS: 2,
};

export async function createOverPrediction(
  userId: string,
  matchId: string,
  innings: number,
  overNumber: number,
  bucket: PredictionBucket
) {
  return prisma.$transaction(
    async (tx) => {
      const match = await tx.match.findUnique({
        where: { id: matchId },
        include: { state: true },
      });

      if (!match || !match.state) {
        throw new Error("MATCH_NOT_FOUND");
      }

      const state = match.state;

      if (match.status !== "LIVE") {
        throw new Error("MATCH_NOT_LIVE");
      }

      if (innings !== state.currentInnings) {
        throw new Error("INVALID_INNINGS");
      }

      // Check whether the requested over has already received
      // a delivery in the current match cycle.
      const ballsAlreadyDelivered = await tx.ball.count({
        where: {
          matchId,
          cycleNumber: state.cycleNumber,
          innings,
          overNumber,
        },
      });

      if (ballsAlreadyDelivered > 0) {
        throw new Error("OVER_ALREADY_STARTED");
      }

      // Predictions are allowed only for the next upcoming over.
      const upcomingOver =
        Math.floor(state.legalBalls / 6) +
        1 +
        (state.legalBalls % 6 === 0 ? 0 : 1);

      if (overNumber !== upcomingOver) {
        throw new Error("NOT_UPCOMING_OVER");
      }

      // Prevent duplicate predictions within the same cycle.
      const existing = await tx.prediction.findUnique({
        where: {
          userId_matchId_cycleNumber_innings_overNumber: {
            userId,
            matchId,
            cycleNumber: state.cycleNumber,
            innings,
            overNumber,
          },
        },
      });

      if (existing) {
        throw new Error("PREDICTION_ALREADY_EXISTS");
      }

      return tx.prediction.create({
        data: {
          userId,
          matchId,
          cycleNumber: state.cycleNumber,
          innings,
          overNumber,
          bucket,
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    }
  );
}

/**
 * Scores predictions once an over has received six legal deliveries.
 * Safe to call repeatedly: only predictions with scoredAt = null are updated.
 */
export async function scoreCompletedOver(
  matchId: string,
  cycleNumber: number,
  innings: number,
  overNumber: number
) {
  return prisma.$transaction(async (tx) => {
    const overFilter = {
      matchId,
      cycleNumber,
      innings,
      overNumber,
    };

    const legalBallCount = await tx.ball.count({
      where: {
        ...overFilter,
        isLegal: true,
      },
    });

    if (legalBallCount < 6) {
      return { scored: false, reason: "OVER_NOT_COMPLETE" };
    }

    const overRuns = await tx.ball.aggregate({
      where: overFilter,
      _sum: {
        totalRuns: true,
      },
    });

    const actualRuns = overRuns._sum.totalRuns ?? 0;

    const actualBucket: PredictionBucket =
      actualRuns <= 5
        ? "ZERO_TO_FIVE"
        : actualRuns <= 10
          ? "SIX_TO_TEN"
          : "ELEVEN_PLUS";

    const predictions = await tx.prediction.findMany({
      where: {
        ...overFilter,
        scoredAt: null,
      },
      select: {
        id: true,
        bucket: true,
      },
    });

    const actualIndex = bucketIndex[actualBucket];
    const scoredAt = new Date();

    for (const prediction of predictions) {
      const distance = Math.abs(
        bucketIndex[prediction.bucket] - actualIndex
      );

      const points = distance === 0 ? 10 : distance === 1 ? 3 : 0;

      await tx.prediction.updateMany({
        where: {
          id: prediction.id,
          scoredAt: null,
        },
        data: {
          points,
          scoredAt,
        },
      });
    }

    return {
      scored: true,
      actualRuns,
      actualBucket,
      predictionsScored: predictions.length,
    };
  });
}

/**
 * Settles all remaining predictions when an innings ends.
 *
 * Completed overs receive normal scoring.
 * Unfinished or never-started overs receive zero points.
 * Only predictions belonging to the specified cycle are settled.
 */
export async function settleEndedInnings(
  matchId: string,
  cycleNumber: number,
  innings: number
) {
  return prisma.$transaction(async (tx) => {
    const predictions = await tx.prediction.findMany({
      where: {
        matchId,
        cycleNumber,
        innings,
        scoredAt: null,
      },
      select: {
        id: true,
        bucket: true,
        overNumber: true,
      },
    });

    if (predictions.length === 0) {
      return {
        settled: 0,
        normallyScored: 0,
        zeroPointSettlements: 0,
      };
    }

    const scoredAt = new Date();
    let normallyScored = 0;
    let zeroPointSettlements = 0;

    for (const prediction of predictions) {
      const overFilter = {
        matchId,
        cycleNumber,
        innings,
        overNumber: prediction.overNumber,
      };

      const legalBallCount = await tx.ball.count({
        where: {
          ...overFilter,
          isLegal: true,
        },
      });

      let points = 0;

      // A completed over retains the normal prediction scoring rules.
      if (legalBallCount >= 6) {
        const overRuns = await tx.ball.aggregate({
          where: overFilter,
          _sum: {
            totalRuns: true,
          },
        });

        const actualRuns = overRuns._sum.totalRuns ?? 0;

        const actualBucket: PredictionBucket =
          actualRuns <= 5
            ? "ZERO_TO_FIVE"
            : actualRuns <= 10
              ? "SIX_TO_TEN"
              : "ELEVEN_PLUS";

        const distance = Math.abs(
          bucketIndex[prediction.bucket] - bucketIndex[actualBucket]
        );

        points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
        normallyScored++;
      } else {
        zeroPointSettlements++;
      }

      await tx.prediction.updateMany({
        where: {
          id: prediction.id,
          scoredAt: null,
        },
        data: {
          points,
          scoredAt,
        },
      });
    }

    return {
      settled: predictions.length,
      normallyScored,
      zeroPointSettlements,
    };
  });
}

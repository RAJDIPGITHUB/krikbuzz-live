
import {
  ExtraType,
  Prisma,
  WicketType,
} from "@prisma/client";

import { prisma } from "../config/database";
import {
  broadcastBall,
  broadcastCommentary,
} from "../websocket/socketHub";
import {
  scoreCompletedOver,
  settleEndedInnings,
} from "../services/predictionService";
import { generateBallCommentary } from "../services/aiCommentaryService";
import { ensureLiveDemoMatch } from "../services/demoMatchManager";

const INTERVAL_MS = 3000;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;

let simulatorRunning = false;
let simulatorCycleRunning = false;
let simulatorTimer: ReturnType<typeof setInterval> | null = null;

// Prevent overlapping deliveries for the same match.
const matchesInProgress = new Set<string>();

interface DeliveryOutcome {
  batterRuns: number;
  extras: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  strikeRotationRuns: number;
}

const battingOrders: Record<string, string[]> = {
  India: [
    "Rohit Sharma",
    "Virat Kohli",
    "Shubman Gill",
    "KL Rahul",
    "Hardik Pandya",
    "Ravindra Jadeja",
    "Jasprit Bumrah",
    "Suryakumar Yadav",
    "Rishabh Pant",
    "Kuldeep Yadav",
    "Mohammed Siraj",
  ],
  Australia: [
    "David Warner",
    "Travis Head",
    "Steve Smith",
    "Marnus Labuschagne",
    "Glenn Maxwell",
    "Pat Cummins",
    "Mitchell Starc",
    "Alex Carey",
    "Josh Inglis",
    "Adam Zampa",
    "Josh Hazlewood",
  ],
};

function randomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function generateDelivery(): DeliveryOutcome {
  const roll = Math.random();

  // Wide: one extra, illegal delivery.
  if (roll < 0.035) {
    return {
      batterRuns: 0,
      extras: 1,
      totalRuns: 1,
      extraType: "WIDE",
      isLegal: false,
      isWicket: false,
      wicketType: null,
      strikeRotationRuns: 0,
    };
  }

  // No-ball: one penalty extra plus possible batter runs.
  if (roll < 0.065) {
    const batterRuns = randomItem([0, 0, 1, 2, 4, 6]);

    return {
      batterRuns,
      extras: 1,
      totalRuns: batterRuns + 1,
      extraType: "NO_BALL",
      isLegal: false,
      isWicket: false,
      wicketType: null,
      strikeRotationRuns: batterRuns,
    };
  }

  // Byes.
  if (roll < 0.085) {
    const runs = randomItem([1, 1, 2, 3, 4]);

    return {
      batterRuns: 0,
      extras: runs,
      totalRuns: runs,
      extraType: "BYE",
      isLegal: true,
      isWicket: false,
      wicketType: null,
      strikeRotationRuns: runs,
    };
  }

  // Leg-byes.
  if (roll < 0.105) {
    const runs = randomItem([1, 1, 2, 3, 4]);

    return {
      batterRuns: 0,
      extras: runs,
      totalRuns: runs,
      extraType: "LEG_BYE",
      isLegal: true,
      isWicket: false,
      wicketType: null,
      strikeRotationRuns: runs,
    };
  }

  // Normal legal delivery.
  const outcomeRoll = Math.random();

  if (outcomeRoll < 0.075) {
    return {
      batterRuns: 0,
      extras: 0,
      totalRuns: 0,
      extraType: "NONE",
      isLegal: true,
      isWicket: true,
      wicketType: randomItem([
        "BOWLED",
        "CAUGHT",
        "LBW",
        "STUMPED",
        "HIT_WICKET",
      ]),
      strikeRotationRuns: 0,
    };
  }

  const batterRuns = randomItem([
    0, 0, 0, 0,
    1, 1, 1, 1, 1,
    2, 2,
    3,
    4, 4,
    6,
  ]);

  return {
    batterRuns,
    extras: 0,
    totalRuns: batterRuns,
    extraType: "NONE",
    isLegal: true,
    isWicket: false,
    wicketType: null,
    strikeRotationRuns: batterRuns,
  };
}

function getBattingPlayers(
  players: { id: string; name: string; teamName: string }[],
  teamName: string
) {
  const order = battingOrders[teamName];

  if (!order) {
    throw new Error(`No batting order configured for ${teamName}`);
  }

  const teamPlayers = players.filter(
    (player) => player.teamName === teamName
  );

  const ordered = order.map((name) =>
    teamPlayers.find((player) => player.name === name)
  );

  if (ordered.some((player) => !player)) {
    throw new Error(`Incomplete batting lineup for ${teamName}`);
  }

  return ordered.filter(
    (player): player is NonNullable<typeof player> => player !== undefined
  );
}

function swapStrike<T>(a: T, b: T): [T, T] {
  return [b, a];
}

/**
 * Generate, save and broadcast AI commentary asynchronously.
 * Commentary never blocks the ball broadcast.
 */

async function generateAndBroadcastCommentary(
  match: {
    id: string;
    teamA: string;
    teamB: string;
     playerNames: string[];
  },
  ball: {
    id: string;
    innings: number;
    overNumber: number;
    deliveryNumber: number;
    batterRuns: number;
    totalRuns: number;
    extras: number;
    isWicket: boolean;
    wicketType: string | null;
  },
  currentRuns: number,
  currentWickets: number,
  legalBalls: number
): Promise<void> {
  try {
    const ballPlayers = await prisma.ball.findUnique({
  where: {
    id: ball.id,
  },
  select: {
    batter: {
      select: {
        name: true,
      },
    },
    bowler: {
      select: {
        name: true,
      },
    },
  },
});

const commentary = await generateBallCommentary({
  teamA: match.teamA,
  teamB: match.teamB,
  batterName: ballPlayers?.batter.name ?? null,
  bowlerName: ballPlayers?.bowler.name ?? null,
  innings: ball.innings,
  overNumber: ball.overNumber,
  deliveryNumber: ball.deliveryNumber,
  batterRuns: ball.batterRuns,
  totalRuns: ball.totalRuns,
  extras: ball.extras,
  isWicket: ball.isWicket,
  wicketType: ball.wicketType,
  playerNames: match.playerNames,
  currentRuns,
  currentWickets,
  legalBalls,
});

    const savedCommentary = await prisma.aiCommentary.create({
      data: {
        matchId: match.id,
        ballId: ball.id,
        innings: ball.innings,
        overNumber: ball.overNumber,
        deliveryNumber: ball.deliveryNumber,
        text: commentary.text,
        source: commentary.source,
      },
    });

    broadcastCommentary(match.id, savedCommentary);

  } catch (error) {
    console.error(
      `Commentary persistence or broadcast failed for match ${match.id}:`,
      error
    );
  }
}


/**
 * Simulate one delivery for a specific match.
 */
export async function simulateBall(matchId: string): Promise<{ ball: Prisma.BallGetPayload<{}>; deliveryNumber: number; currentRuns: number; currentWickets: number; legalBalls: number; inningsEnded: boolean } | null> {
  if (matchesInProgress.has(matchId)) return null;

  matchesInProgress.add(matchId);

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        state: true,
        players: true,
      },
    });

    if (!match || !match.state) {
      console.error(`Match ${matchId} or its state not found.`);
      return null;
    }

    if (match.status !== "LIVE") return null;

    const state = match.state;

    // Defensive check for a match that has reached its configured limit.
    if (
      state.legalBalls >= MAX_OVERS * 6 ||
      state.wickets >= MAX_WICKETS
    ) {
      console.warn(
        `Match ${match.id} has reached its innings limit but is still LIVE.`
      );
      return null;
    }

    const battingTeam =
      state.currentInnings === 1 ? match.teamA : match.teamB;

    const bowlingTeam =
      state.currentInnings === 1 ? match.teamB : match.teamA;

    const batters = getBattingPlayers(match.players, battingTeam);

    const bowlers = match.players.filter(
      (player) => player.teamName === bowlingTeam
    );

    if (bowlers.length === 0) {
      throw new Error(`No bowlers found for ${bowlingTeam}`);
    }

    if (!state.strikerId || !state.nonStrikerId) {
      throw new Error("Current striker or non-striker is missing.");
    }

    const batter = batters.find(
      (player) => player.id === state.strikerId
    );

    const bowler = randomItem(bowlers);

    if (!batter) {
      throw new Error("Current striker not found in batting lineup.");
    }

    const outcome = generateDelivery();

    const overNumber = Math.floor(state.legalBalls / 6) + 1;

    const updatedLegalBalls =
      state.legalBalls + (outcome.isLegal ? 1 : 0);

    const updatedRuns = state.currentRuns + outcome.totalRuns;

    const updatedWickets =
      state.wickets + (outcome.isWicket ? 1 : 0);

    const overCompleted =
      outcome.isLegal && updatedLegalBalls % 6 === 0;

    const inningsCompleted =
      updatedLegalBalls >= MAX_OVERS * 6 ||
      updatedWickets >= MAX_WICKETS;

    const targetReached =
      state.currentInnings === 2 &&
      state.targetRuns !== null &&
      updatedRuns >= state.targetRuns;

    const result = await prisma.$transaction(
      async (tx) => {
        // Count every delivery attempt, including wides and no-balls.
        const deliveryNumber =
          (await tx.ball.count({
            where: {
              matchId: match.id,
              cycleNumber: state.cycleNumber,
              innings: state.currentInnings,
              overNumber,
            },
          })) + 1;

        const ball = await tx.ball.create({
          data: {
            matchId: match.id,
            seq: state.nextSeq,
            cycleNumber: state.cycleNumber,
            innings: state.currentInnings,
            overNumber,
            deliveryNumber,
            batterId: batter.id,
            bowlerId: bowler.id,
            dismissedPlayerId: outcome.isWicket ? batter.id : null,
            batterRuns: outcome.batterRuns,
            extras: outcome.extras,
            totalRuns: outcome.totalRuns,
            extraType: outcome.extraType,
            isLegal: outcome.isLegal,
            isWicket: outcome.isWicket,
            wicketType: outcome.wicketType,
          },
        });

        let strikerId: string | null = state.strikerId;
        let nonStrikerId: string | null = state.nonStrikerId;
        let nextBatterIndex = state.nextBatterIndex;

        // Rotate strike for completed running runs.
        if (outcome.strikeRotationRuns % 2 === 1) {
          [strikerId, nonStrikerId] = swapStrike(
            strikerId,
            nonStrikerId
          );
        }

        // Replace the dismissed striker.
        if (outcome.isWicket) {
          const nextBatter = batters[nextBatterIndex];

          nextBatterIndex += 1;

          strikerId = nextBatter?.id ?? null;
        }

        // Change ends after a completed over.
        if (
          overCompleted &&
          strikerId !== null &&
          nonStrikerId !== null
        ) {
          [strikerId, nonStrikerId] = swapStrike(
            strikerId,
            nonStrikerId
          );
        }

        let nextState = {
          nextSeq: state.nextSeq + 1,
          cycleNumber: state.cycleNumber,
          currentInnings: state.currentInnings,
          currentRuns: updatedRuns,
          wickets: updatedWickets,
          legalBalls: updatedLegalBalls,
          currentOver: Math.min(
            Math.floor(updatedLegalBalls / 6) + 1,
            MAX_OVERS
          ),
          strikerId,
          nonStrikerId,
          nextBatterIndex,
          maxOvers: MAX_OVERS,
          firstInningsRuns: state.firstInningsRuns,
          targetRuns: state.targetRuns,
        };

        const inningsEnded =
          inningsCompleted || targetReached;

        if (inningsEnded && state.currentInnings === 1) {
          // First innings finished. Start the second innings.
          const secondInningsBatters = getBattingPlayers(
            match.players,
            match.teamB
          );

          nextState = {
            nextSeq: state.nextSeq + 1,
            cycleNumber: state.cycleNumber,
            currentInnings: 2,
            currentRuns: 0,
            wickets: 0,
            legalBalls: 0,
            currentOver: 1,
            strikerId: secondInningsBatters[0].id,
            nonStrikerId: secondInningsBatters[1].id,
            nextBatterIndex: 2,
            maxOvers: MAX_OVERS,
            firstInningsRuns: updatedRuns,
            targetRuns: updatedRuns + 1,
          };

          console.log(
            `First innings complete: ${match.teamA} ${updatedRuns}. ` +
            `${match.teamB} target: ${updatedRuns + 1}.`
          );
        }

        if (inningsEnded && state.currentInnings === 2) {
  if (match.id === "demo") {
    // The fixed demo match immediately starts a new cycle.
    // Historical balls and global sequence numbers are preserved.
    const nextCycleBatters = getBattingPlayers(
      match.players,
      match.teamA
    );

    nextState = {
      nextSeq: state.nextSeq + 1,
      cycleNumber: state.cycleNumber + 1,
      currentInnings: 1,
      currentRuns: 0,
      wickets: 0,
      legalBalls: 0,
      currentOver: 1,
      strikerId: nextCycleBatters[0].id,
      nonStrikerId: nextCycleBatters[1].id,
      nextBatterIndex: 2,
      maxOvers: MAX_OVERS,
      firstInningsRuns: null,
      targetRuns: null,
    };

    console.log(
      `DEMO CYCLE ${state.cycleNumber} COMPLETED. ` +
      `Starting cycle ${state.cycleNumber + 1}. ` +
      `Next sequence: ${state.nextSeq + 1}`
    );
  } else {
    // Normal matches still complete normally.
    await tx.match.update({
      where: { id: match.id },
      data: { status: "COMPLETED" },
    });

    console.log(
      `MATCH COMPLETED: ${match.teamA} vs ${match.teamB}`
    );
  }
}

        await tx.matchState.update({
          where: { matchId: match.id },
          data: nextState,
        });

        return {
          ball,
          deliveryNumber,
          currentRuns: updatedRuns,
          currentWickets: updatedWickets,
          legalBalls: updatedLegalBalls,
          inningsEnded,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      }
    );

    // Broadcast only after the database transaction commits.
    broadcastBall(match.id, result.ball, result.ball.seq);

    // Commentary runs independently.
    void generateAndBroadcastCommentary(
      {
        id: match.id,
        teamA: match.teamA,
        teamB: match.teamB,
        playerNames: match.players.map((player) => player.name),
      },
      {
        id: result.ball.id,
        innings: result.ball.innings,
        overNumber: result.ball.overNumber,
        deliveryNumber: result.deliveryNumber,
        batterRuns: result.ball.batterRuns,
        totalRuns: result.ball.totalRuns,
        extras: result.ball.extras,
        isWicket: result.ball.isWicket,
        wicketType: result.ball.wicketType,
      },
      result.currentRuns,
      result.currentWickets,
      result.legalBalls
    );

    // Score predictions only after the over has completed.
    if (
      outcome.isLegal &&
      result.legalBalls % 6 === 0
    ) {
      try {
        await scoreCompletedOver(
          match.id,
          result.ball.cycleNumber,
          result.ball.innings,
          result.ball.overNumber
        );
      } catch (error) {
        console.error("Prediction scoring failed:", error);
      }
    }

    // Settle remaining predictions when this innings ends.
    if (result.inningsEnded) {
      try {
        const settlement = await settleEndedInnings(
          match.id,
          result.ball.cycleNumber,
          result.ball.innings
        );

        console.log(
          `Innings ${result.ball.innings} prediction settlement:`,
          settlement
        );
      } catch (error) {
        console.error("Prediction settlement failed:", error);
      }
    }

    // Standard cricket notation: 0.1 ... 19.5 ... 20.0.
    const cricketOvers =
      `${Math.floor(result.legalBalls / 6)}.${result.legalBalls % 6}`;

    console.log(
      `Match ${match.id} | ` +
      `Ball #${result.ball.seq} | ` +
      `Innings ${result.ball.innings} | ` +
      `${cricketOvers} | ` +
      `${batter.name} | ` +
      `${outcome.totalRuns} run(s) | ` +
      `${outcome.isWicket ? "WICKET" : "NO WICKET"} | ` +
      `Score: ${result.currentRuns}/${result.currentWickets}`
    );

    if (result.inningsEnded && result.ball.innings === 2) {
      console.log(`Match ${match.id} has finished.`);
    }

    return result;
  } catch (error) {
    console.error(`Simulator error for match ${matchId}:`, error);
    throw error;
  } finally {
    matchesInProgress.delete(matchId);
  }
}

/**
 * Find every LIVE match and simulate one delivery for each.
 * Only one complete simulation cycle may run at a time.
 */
async function simulateLiveMatches(): Promise<void> {
  if (simulatorCycleRunning) {
    console.log("Previous simulation cycle still running. Skipping tick.");
    return;
  }

  simulatorCycleRunning = true;

  try {
    // Ensure that the fixed demo match is always live.
    await ensureLiveDemoMatch();

    const liveMatches = await prisma.match.findMany({
      where: { status: "LIVE" },
      select: {
        id: true,
        state: {
          select: {
            matchId: true,
          },
        },
      },
    });

    const activeMatches = liveMatches.filter(
      (match) => match.state !== null
    );

    // Process sequentially to reduce database transaction contention.
    for (const match of activeMatches) {
  try {
    await simulateBall(match.id);
  } catch (error) {
    console.error(
      `Automatic simulation failed for match ${match.id}:`,
      error
    );
  }
}
  } catch (error) {
    console.error("Live match simulation cycle failed:", error);
  } finally {
    simulatorCycleRunning = false;
  }
}

export function startCricketSimulator(): void {
  if (simulatorRunning) {
    console.log("Cricket simulator is already running.");
    return;
  }

  simulatorRunning = true;

  console.log(
    "Cricket simulator started. Every LIVE match advances every 3 seconds."
  );

  // Process all live matches immediately.
  void simulateLiveMatches();

  simulatorTimer = setInterval(() => {
    void simulateLiveMatches();
  }, INTERVAL_MS);
}

export function stopCricketSimulator(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }

  simulatorRunning = false;

  console.log("Cricket simulator stopped.");
}

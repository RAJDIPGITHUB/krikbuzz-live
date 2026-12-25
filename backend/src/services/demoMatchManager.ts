
import { prisma } from "../config/database";

const DEMO_MATCH_ID = "demo";

const indiaPlayers = [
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
];

const australiaPlayers = [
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
];

export async function ensureLiveDemoMatch(): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Serialize demo initialization across backend instances.
    await tx.$queryRaw`
      SELECT 1 AS locked
      FROM (
        SELECT pg_advisory_xact_lock(42020261223)
      ) AS advisory_lock
    `;

    const existingMatch = await tx.match.findUnique({
      where: {
        id: DEMO_MATCH_ID,
      },
      select: {
        id: true,
        status: true,
      },
    });

    // Never reset a match that is already running.
    if (existingMatch?.status === "LIVE") {
      return DEMO_MATCH_ID;
    }

    // Reuse the existing match and preserve all historical records.
    if (existingMatch) {
      const [state, players] = await Promise.all([
        tx.matchState.findUnique({
          where: {
            matchId: DEMO_MATCH_ID,
          },
        }),
        tx.player.findMany({
          where: {
            matchId: DEMO_MATCH_ID,
          },
        }),
      ]);

      if (!state) {
        throw new Error("Existing demo match has no MatchState.");
      }

      const striker = players.find(
        (player) => player.name === "Rohit Sharma"
      );

      const nonStriker = players.find(
        (player) => player.name === "Virat Kohli"
      );

      if (!striker || !nonStriker) {
        throw new Error(
          "Could not find the opening batters for the existing demo match."
        );
      }

      const nextCycleNumber = state.cycleNumber + 1;

      // Reset match state while preserving globally increasing ball sequence.
      await tx.matchState.update({
        where: {
          matchId: DEMO_MATCH_ID,
        },
        data: {
          cycleNumber: nextCycleNumber,
          currentInnings: 1,
          currentRuns: 0,
          wickets: 0,
          legalBalls: 0,
          currentOver: 1,
          strikerId: striker.id,
          nonStrikerId: nonStriker.id,
          nextBatterIndex: 2,
          maxOvers: 20,
          firstInningsRuns: null,
          targetRuns: null,
        },
      });

      await tx.match.update({
        where: {
          id: DEMO_MATCH_ID,
        },
        data: {
          status: "LIVE",
        },
      });

      console.log("--------------------------------");
      console.log("DEMO MATCH RESTARTED");
      console.log("Match ID:", DEMO_MATCH_ID);
      console.log("Cycle:", nextCycleNumber);
      console.log("Teams: India vs Australia");
      console.log("Historical balls preserved");
      console.log("Next sequence:", state.nextSeq);
      console.log("Status: LIVE");
      console.log("--------------------------------");

      return DEMO_MATCH_ID;
    }

    // Create the fixed demo match only if it does not exist.
    await tx.match.create({
      data: {
        id: DEMO_MATCH_ID,
        teamA: "India",
        teamB: "Australia",
        status: "LIVE",
      },
    });

    await tx.player.createMany({
      data: [
        ...indiaPlayers.map((name) => ({
          matchId: DEMO_MATCH_ID,
          name,
          teamName: "India",
        })),
        ...australiaPlayers.map((name) => ({
          matchId: DEMO_MATCH_ID,
          name,
          teamName: "Australia",
        })),
      ],
    });

    const players = await tx.player.findMany({
      where: {
        matchId: DEMO_MATCH_ID,
      },
    });

    const striker = players.find(
      (player) => player.name === "Rohit Sharma"
    );

    const nonStriker = players.find(
      (player) => player.name === "Virat Kohli"
    );

    if (!striker || !nonStriker) {
      throw new Error(
        "Could not initialize opening batters for demo match."
      );
    }

    await tx.matchState.create({
      data: {
        matchId: DEMO_MATCH_ID,
        nextSeq: 1,
        cycleNumber: 1,
        currentInnings: 1,
        currentRuns: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 1,
        strikerId: striker.id,
        nonStrikerId: nonStriker.id,
        nextBatterIndex: 2,
        maxOvers: 20,
        firstInningsRuns: null,
        targetRuns: null,
      },
    });

    console.log("--------------------------------");
    console.log("NEW DEMO MATCH CREATED");
    console.log("Match ID:", DEMO_MATCH_ID);
    console.log("Cycle: 1");
    console.log("Teams: India vs Australia");
    console.log("Players:", players.length);
    console.log("Opening batters: Rohit Sharma and Virat Kohli");
    console.log("Status: LIVE");
    console.log("--------------------------------");

    return DEMO_MATCH_ID;
  });
}

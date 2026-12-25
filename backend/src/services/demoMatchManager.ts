
import { prisma } from "../config/database";

const DEMO_MATCH_PREFIX = "demo";
const DEMO_LOCK_ID = 42020261223;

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

function getNextDemoMatchId(existingIds: string[]): string {
  let highestNumber = 0;

  for (const id of existingIds) {
    if (id === DEMO_MATCH_PREFIX) {
      highestNumber = Math.max(highestNumber, 1);
      continue;
    }

    const match = id.match(/^demo-(\d+)$/);

    if (match) {
      highestNumber = Math.max(
        highestNumber,
        Number(match[1])
      );
    }
  }

  return highestNumber === 0
    ? DEMO_MATCH_PREFIX
    : `${DEMO_MATCH_PREFIX}-${highestNumber + 1}`;
}

/**
 * Match only valid demo fixture IDs:
 * demo, demo-2, demo-3, etc.
 *
 * This avoids accidentally including unrelated IDs
 * such as demolition-test.
 */
const demoMatchIdFilter = {
  OR: [
    { id: DEMO_MATCH_PREFIX },
    { id: { startsWith: `${DEMO_MATCH_PREFIX}-` } },
  ],
};

/**
 * Ensure that a separate demo fixture is LIVE.
 *
 * Completed matches are never reset or reused.
 * Every new fixture receives its own players and MatchState.
 */
export async function ensureLiveDemoMatch(): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Prevent concurrent backend instances creating duplicate fixtures.
    await tx.$queryRaw`
      SELECT 1 AS locked
      FROM (
        SELECT pg_advisory_xact_lock(42020261223)
      ) AS advisory_lock
    `;

    // Reuse an existing LIVE demo fixture if one exists.
    const liveMatch = await tx.match.findFirst({
      where: {
        ...demoMatchIdFilter,
        status: "LIVE",
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
      },
    });

    if (liveMatch) {
      return liveMatch.id;
    }

    // Find all previous demo fixture IDs.
    const existingMatches = await tx.match.findMany({
      where: demoMatchIdFilter,
      select: {
        id: true,
      },
    });

    const nextMatchId = getNextDemoMatchId(
      existingMatches.map((match) => match.id)
    );

    // Create a completely independent match.
    await tx.match.create({
      data: {
        id: nextMatchId,
        teamA: "India",
        teamB: "Australia",
        status: "LIVE",
      },
    });

    await tx.player.createMany({
      data: [
        ...indiaPlayers.map((name) => ({
          matchId: nextMatchId,
          name,
          teamName: "India",
        })),
        ...australiaPlayers.map((name) => ({
          matchId: nextMatchId,
          name,
          teamName: "Australia",
        })),
      ],
    });

    const players = await tx.player.findMany({
      where: {
        matchId: nextMatchId,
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

    // Initialize a fresh innings state for this fixture.
    await tx.matchState.create({
      data: {
        matchId: nextMatchId,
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
    console.log("NEW DEMO FIXTURE CREATED");
    console.log("Match ID:", nextMatchId);
    console.log("Teams: India vs Australia");
    console.log("Players:", players.length);
    console.log("Status: LIVE");
    console.log("--------------------------------");

    return nextMatchId;
  });
}


import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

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

async function main() {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.match.findUnique({
      where: { id: "test-20-over" },
    });

    if (existing) {
      throw new Error(
        "test-20-over already exists. Refusing to overwrite it."
      );
    }

    await tx.match.create({
      data: {
        id: "test-20-over",
        teamA: "India",
        teamB: "Australia",
        status: "LIVE",
      },
    });

    await tx.player.createMany({
      data: [
        ...indiaPlayers.map((name) => ({
          matchId: "test-20-over",
          name,
          teamName: "India",
        })),
        ...australiaPlayers.map((name) => ({
          matchId: "test-20-over",
          name,
          teamName: "Australia",
        })),
      ],
    });

    const players = await tx.player.findMany({
      where: { matchId: "test-20-over" },
    });

    const striker = players.find(
      (player) => player.name === "Rohit Sharma"
    );

    const nonStriker = players.find(
      (player) => player.name === "Virat Kohli"
    );

    if (!striker || !nonStriker) {
      throw new Error("Opening batters could not be initialized.");
    }

    await tx.matchState.create({
      data: {
        matchId: "test-20-over",
        currentInnings: 1,
        currentRuns: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 1,
        nextSeq: 1,
        strikerId: striker.id,
        nonStrikerId: nonStriker.id,
        nextBatterIndex: 2,
        maxOvers: 20,
      },
    });
  });

  console.log("Test match created successfully.");
  console.log("Match ID: test-20-over");
  console.log("Teams: India vs Australia");
  console.log("Players: 22");
  console.log("Opening batters: Rohit Sharma and Virat Kohli");
  console.log("Status: LIVE");
}

main()
  .catch((error) => {
    console.error("Test match creation failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

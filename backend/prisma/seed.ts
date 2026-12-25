
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Krikbuzz Live database...");

  // Create or update the demo match.
  const match = await prisma.match.upsert({
    where: { id: "demo" },
    update: {},
    create: {
      id: "demo",
      teamA: "India",
      teamB: "Australia",
      status: "LIVE",
    },
  });

  console.log("Demo match:", match.id);

  // Create 11 players for each team.
  const players = [
    // India
    { name: "Rohit Sharma", teamName: "India" },
    { name: "Virat Kohli", teamName: "India" },
    { name: "Shubman Gill", teamName: "India" },
    { name: "KL Rahul", teamName: "India" },
    { name: "Hardik Pandya", teamName: "India" },
    { name: "Ravindra Jadeja", teamName: "India" },
    { name: "Jasprit Bumrah", teamName: "India" },
    { name: "Suryakumar Yadav", teamName: "India" },
    { name: "Rishabh Pant", teamName: "India" },
    { name: "Kuldeep Yadav", teamName: "India" },
    { name: "Mohammed Siraj", teamName: "India" },

    // Australia
    { name: "David Warner", teamName: "Australia" },
    { name: "Travis Head", teamName: "Australia" },
    { name: "Steve Smith", teamName: "Australia" },
    { name: "Marnus Labuschagne", teamName: "Australia" },
    { name: "Glenn Maxwell", teamName: "Australia" },
    { name: "Pat Cummins", teamName: "Australia" },
    { name: "Mitchell Starc", teamName: "Australia" },
    { name: "Alex Carey", teamName: "Australia" },
    { name: "Josh Inglis", teamName: "Australia" },
    { name: "Adam Zampa", teamName: "Australia" },
    { name: "Josh Hazlewood", teamName: "Australia" },
  ];

  for (const player of players) {
    await prisma.player.upsert({
      where: {
        matchId_name: {
          matchId: "demo",
          name: player.name,
        },
      },
      update: {
        teamName: player.teamName,
      },
      create: {
        matchId: "demo",
        name: player.name,
        teamName: player.teamName,
      },
    });
  }

  // Fetch team players.
  const indiaPlayers = await prisma.player.findMany({
    where: {
      matchId: "demo",
      teamName: "India",
    },
  });

  const australiaPlayers = await prisma.player.findMany({
    where: {
      matchId: "demo",
      teamName: "Australia",
    },
  });

  // Validate team sizes.
  if (indiaPlayers.length !== 11 || australiaPlayers.length !== 11) {
    throw new Error(
      `Expected 11 players per team. India: ${indiaPlayers.length}, Australia: ${australiaPlayers.length}`
    );
  }

  // Find opening batters.
  const openingStriker = indiaPlayers.find(
    (player) => player.name === "Rohit Sharma"
  );

  const openingNonStriker = indiaPlayers.find(
    (player) => player.name === "Virat Kohli"
  );

  // Explicit undefined checks.
  if (openingStriker === undefined) {
    throw new Error("Rohit Sharma not found in India players.");
  }

  if (openingNonStriker === undefined) {
    throw new Error("Virat Kohli not found in India players.");
  }

  // Extract guaranteed string IDs.
  const strikerId: string = openingStriker.id;
  const nonStrikerId: string = openingNonStriker.id;

  console.log("Opening striker:", openingStriker.name);
  console.log("Opening non-striker:", openingNonStriker.name);

  // Check existing state and ball history.
  const existingState = await prisma.matchState.findUnique({
    where: { matchId: "demo" },
  });

  const existingBallCount = await prisma.ball.count({
    where: { matchId: "demo" },
  });

  if (!existingState) {
    await prisma.matchState.create({
      data: {
        matchId: "demo",
        nextSeq: 1,
        currentInnings: 1,
        currentRuns: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 1,
        strikerId,
        nonStrikerId,
        nextBatterIndex: 2,
        maxOvers: 20,
        firstInningsRuns: null,
        targetRuns: null,
      },
    });

    console.log("New match state initialized.");
  } else if (existingBallCount === 0) {
    await prisma.matchState.update({
      where: { matchId: "demo" },
      data: {
        strikerId,
        nonStrikerId,
        nextBatterIndex: 2,
        maxOvers: 20,
        firstInningsRuns: null,
        targetRuns: null,
      },
    });

    console.log("Opening batting state initialized.");
  } else {
    console.log(
      "Existing match balls detected. Preserving current batting state."
    );
  }

  console.log("India players:", indiaPlayers.length);
  console.log("Australia players:", australiaPlayers.length);
  console.log("Total players:", indiaPlayers.length + australiaPlayers.length);
  console.log("Database seeding completed!");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

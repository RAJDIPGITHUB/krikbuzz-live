import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({
      where: { id: "demo" },
    });

    if (!match) {
      throw new Error('Match "demo" was not found. Nothing was reset.');
    }

    const players = await tx.player.findMany({
      where: {
        matchId: "demo",
        name: { in: ["Rohit Sharma", "Virat Kohli"] },
      },
    });

    const rohit = players.find((player) => player.name === "Rohit Sharma");
    const virat = players.find((player) => player.name === "Virat Kohli");

    if (!rohit || !virat) {
      throw new Error(
        "Opening players not found. Expected Rohit Sharma and Virat Kohli."
      );
    }

    await tx.aiCommentary.deleteMany({
      where: { matchId: "demo" },
    });

    await tx.prediction.deleteMany({
      where: { matchId: "demo" },
    });

    await tx.ball.deleteMany({
      where: { matchId: "demo" },
    });

    await tx.matchState.upsert({
      where: { matchId: "demo" },
      create: {
        matchId: "demo",
        nextSeq: 1,
        currentInnings: 1,
        currentRuns: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 1,
        strikerId: rohit.id,
        nonStrikerId: virat.id,
        nextBatterIndex: 2,
        maxOvers: 20,
        firstInningsRuns: null,
        targetRuns: null,
      },
      update: {
        nextSeq: 1,
        currentInnings: 1,
        currentRuns: 0,
        wickets: 0,
        legalBalls: 0,
        currentOver: 1,
        strikerId: rohit.id,
        nonStrikerId: virat.id,
        nextBatterIndex: 2,
        maxOvers: 20,
        firstInningsRuns: null,
        targetRuns: null,
      },
    });

    await tx.match.update({
      where: { id: "demo" },
      data: { status: "LIVE" },
    });

    console.log("Demo match reset successfully.");
    console.log("Balls: 0 | Score: 0/0 | Overs: 0.0");
    console.log("Innings: 1 | Batting: India");
    console.log("Striker: Rohit Sharma");
    console.log("Non-striker: Virat Kohli");
    console.log("Maximum overs: 20");
    console.log("Users and chat messages were preserved.");
  });
}

main()
  .catch((error) => {
    console.error("Demo match reset failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

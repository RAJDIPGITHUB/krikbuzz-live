-- AlterTable
ALTER TABLE "MatchState" ADD COLUMN     "firstInningsRuns" INTEGER,
ADD COLUMN     "maxOvers" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "nextBatterIndex" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "nonStrikerId" TEXT,
ADD COLUMN     "strikerId" TEXT,
ADD COLUMN     "targetRuns" INTEGER;

-- AddForeignKey
ALTER TABLE "MatchState" ADD CONSTRAINT "MatchState_strikerId_fkey" FOREIGN KEY ("strikerId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchState" ADD CONSTRAINT "MatchState_nonStrikerId_fkey" FOREIGN KEY ("nonStrikerId") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

/*
  Warnings:

  - A unique constraint covering the columns `[userId,matchId,cycleNumber,innings,overNumber]` on the table `Prediction` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "Ball_matchId_innings_overNumber_idx";

-- DropIndex
DROP INDEX "Ball_matchId_innings_seq_idx";

-- DropIndex
DROP INDEX "Prediction_matchId_innings_overNumber_idx";

-- DropIndex
DROP INDEX "Prediction_userId_matchId_innings_overNumber_key";

-- AlterTable
ALTER TABLE "Ball" ADD COLUMN     "cycleNumber" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "MatchState" ADD COLUMN     "cycleNumber" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Prediction" ADD COLUMN     "cycleNumber" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "Ball_matchId_cycleNumber_innings_seq_idx" ON "Ball"("matchId", "cycleNumber", "innings", "seq");

-- CreateIndex
CREATE INDEX "Ball_matchId_cycleNumber_innings_overNumber_idx" ON "Ball"("matchId", "cycleNumber", "innings", "overNumber");

-- CreateIndex
CREATE INDEX "Prediction_matchId_cycleNumber_innings_overNumber_idx" ON "Prediction"("matchId", "cycleNumber", "innings", "overNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Prediction_userId_matchId_cycleNumber_innings_overNumber_key" ON "Prediction"("userId", "matchId", "cycleNumber", "innings", "overNumber");

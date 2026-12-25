-- CreateTable
CREATE TABLE "AiCommentary" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "ballId" TEXT NOT NULL,
    "innings" INTEGER NOT NULL,
    "overNumber" INTEGER NOT NULL,
    "deliveryNumber" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiCommentary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiCommentary_ballId_key" ON "AiCommentary"("ballId");

-- CreateIndex
CREATE INDEX "AiCommentary_matchId_createdAt_idx" ON "AiCommentary"("matchId", "createdAt");

-- CreateIndex
CREATE INDEX "AiCommentary_matchId_innings_overNumber_idx" ON "AiCommentary"("matchId", "innings", "overNumber");

-- AddForeignKey
ALTER TABLE "AiCommentary" ADD CONSTRAINT "AiCommentary_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiCommentary" ADD CONSTRAINT "AiCommentary_ballId_fkey" FOREIGN KEY ("ballId") REFERENCES "Ball"("id") ON DELETE CASCADE ON UPDATE CASCADE;

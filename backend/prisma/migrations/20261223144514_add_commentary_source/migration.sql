-- CreateEnum
CREATE TYPE "CommentarySource" AS ENUM ('AI', 'FALLBACK');

-- AlterTable
ALTER TABLE "AiCommentary" ADD COLUMN     "source" "CommentarySource" NOT NULL DEFAULT 'AI';

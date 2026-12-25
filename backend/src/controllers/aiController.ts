
import { Request, Response } from "express";
import { askMatchQuestion } from "../services/aiQuestionService";

export async function askMatch(req: Request, res: Response) {
  const matchId = req.params.id;
  const userId = req.user?.userId;

  if (typeof matchId !== "string" || !matchId.trim()) {
    res.status(400).json({
      error: "Invalid match ID.",
    });
    return;
  }

  if (!userId) {
    res.status(401).json({
      error: "Authentication required.",
    });
    return;
  }

  const question = req.body?.question;

  if (typeof question !== "string") {
    res.status(400).json({
      error: "Question must be a string.",
    });
    return;
  }

  const cleanedQuestion = question.trim();

  if (cleanedQuestion.length < 5) {
    res.status(400).json({
      error: "Question must contain at least 5 characters.",
    });
    return;
  }

  if (cleanedQuestion.length > 500) {
    res.status(400).json({
      error: "Question cannot exceed 500 characters.",
    });
    return;
  }

  try {
    const result = await askMatchQuestion(
      userId,
      matchId,
      cleanedQuestion
    );

    res.status(200).json({
      message: "AI answer generated successfully.",
      ...result,
    });
  } catch (error: unknown) {
    const errorCode =
      error instanceof Error ? error.message : "";

    switch (errorCode) {
      case "MATCH_NOT_FOUND":
        res.status(404).json({
          error: "Match not found.",
        });
        return;

      case "QUESTION_RATE_LIMIT":
        res.status(429).json({
          error: "You can ask a maximum of 3 questions per minute.",
        });
        return;

      case "GLOBAL_AI_RATE_LIMIT":
        res.status(429).json({
          error: "AI is currently busy. Please try again shortly.",
        });
        return;

      case "GEMINI_COOLDOWN":
      case "AI_QUOTA_EXCEEDED":
        res.status(429).json({
          error: "AI temporarily unavailable due to API quota limits. Please try again later.",
        });
        return;

      case "AI_UNAVAILABLE":
      case "AI_GENERATION_FAILED":
      case "EMPTY_AI_RESPONSE":
        res.status(503).json({
          error: "Unable to generate an answer right now.",
        });
        return;

      case "RATE_LIMIT_FAILED":
        res.status(503).json({
        error: "Question service temporarily unavailable.",
      });
      return;

      default:
        console.error("AI controller error:", error);

        res.status(500).json({
          error: "Internal server error.",
        });
        return;
    }
  }
}

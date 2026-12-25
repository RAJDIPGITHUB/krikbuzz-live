import { Request, Response } from "express";
import { z } from "zod";

import {
  createChatMessage,
  getChatHistory,
  deleteChatMessage,
  enforceChatRateLimit,
} from "../services/chatService";

import { moderateChatMessage } from "../services/chatModerationService";

import {
  moderateChatMessageWithAI,
} from "../services/aiChatModerationService";

const messageSchema = z.object({
  text: z.string(),
});

function getParamId(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("INVALID_ID");
  }

  return value;
}

export async function getMessages(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const matchId = getParamId(req.params.id);
    const messages = await getChatHistory(matchId);

    res.status(200).json({
      matchId,
      count: messages.length,
      messages,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "MATCH_NOT_FOUND") {
      res.status(404).json({ error: "Match not found." });
      return;
    }

    console.error("Get chat history error:", error);
    res.status(500).json({ error: "Could not load chat history." });
  }
}

export async function sendMessage(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const matchId = getParamId(req.params.id);

    if (!req.user) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const parsed = messageSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid request body.",
        details: parsed.error.issues,
      });
      return;
    }

    // Step 1: Deterministic local validation and sanitization.
    const localModeration = moderateChatMessage(parsed.data.text);

    if (!localModeration.allowed) {
      const reason = localModeration.reason ?? "INVALID_MESSAGE";
      const status =
        reason === "INAPPROPRIATE_CONTENT" ? 422 : 400;

      res.status(status).json({
        error:
          status === 422
            ? "Message rejected by moderation."
            : "Invalid chat message.",
        reason,
      });
      return;
    }

    // Step 2: Atomic Redis rate limit.
    await enforceChatRateLimit(req.user.userId, matchId);

    // Step 3: AI moderation, with local-validation fallback.
    // Gemini quota exhaustion must not disable user-to-user chat.
    try {
      const aiModeration = await moderateChatMessageWithAI(
        localModeration.text
      );

      if (!aiModeration.allowed) {
        res.status(422).json({
          error: "Message rejected by moderation.",
          reason: aiModeration.reason ?? "INAPPROPRIATE_CONTENT",
        });
        return;
      }
    } catch (error) {
      const moderationError =
        error instanceof Error ? error.message : "";

      const recoverableAIError = [
        "AI_MODERATION_UNAVAILABLE",
        "AI_MODERATION_FAILED",
        "AI_MODERATION_EMPTY_RESPONSE",
        "AI_MODERATION_INVALID_RESPONSE",
        "AI_MODERATION_QUOTA_EXCEEDED",
      ].includes(moderationError);

      if (!recoverableAIError) {
        throw error;
      }

      console.warn(
        "Gemini moderation unavailable. Continuing with local moderation:",
        moderationError
      );
    }

    // Step 4: Save and broadcast after local validation,
    // rate limiting, and AI moderation when available.
    const message = await createChatMessage(
      req.user.userId,
      matchId,
      localModeration.text
    );

    res.status(201).json({
      message: "Chat message sent successfully.",
      chatMessage: message,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "MATCH_NOT_FOUND") {
      res.status(404).json({ error: "Match not found." });
      return;
    }

    if (code === "CHAT_RATE_LIMIT") {
      res.status(429).json({
        error: "Please slow down before sending more messages.",
      });
      return;
    }

    if (code === "CHAT_RATE_LIMIT_UNAVAILABLE") {
      res.status(503).json({
        error: "Chat rate limiting is temporarily unavailable.",
      });
      return;
    }

    if (code === "DUPLICATE_MESSAGE") {
      res.status(409).json({
        error: "You have already sent this message recently.",
      });
      return;
    }

    if (
      code === "AI_MODERATION_UNAVAILABLE" ||
      code === "AI_MODERATION_FAILED" ||
      code === "AI_MODERATION_EMPTY_RESPONSE" ||
      code === "AI_MODERATION_INVALID_RESPONSE" ||
      code === "AI_MODERATION_QUOTA_EXCEEDED"
    ) {
      res.status(503).json({
        error: "Chat moderation is temporarily unavailable. Please try again later.",
      });
      return;
    }

    console.error("Send chat message error:", error);
    res.status(500).json({ error: "Could not send chat message." });
  }
}

export async function removeMessage(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const messageId = getParamId(req.params.id);

    if (!req.user) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const result = await deleteChatMessage(
      messageId,
      req.user.userId,
      req.user.role
    );

    res.status(200).json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";

    if (code === "MESSAGE_NOT_FOUND") {
      res.status(404).json({
        error: "Chat message not found.",
      });
      return;
    }

    if (code === "NOT_MESSAGE_OWNER") {
      res.status(403).json({
        error: "You can only delete your own messages.",
      });
      return;
    }

    if (code === "DELETE_WINDOW_EXPIRED") {
      res.status(403).json({
        error: "The 5-minute deletion window has expired.",
      });
      return;
    }

    console.error("Delete chat message error:", error);
    res.status(500).json({
      error: "Could not delete chat message.",
    });
  }
}

import { Router } from "express";

import {
  getMessages,
  sendMessage,
  removeMessage,
} from "../controllers/chatController";

import { authenticateToken } from "../middleware/authMiddleware";

const router = Router();

// Public: view chat history.
router.get("/matches/:id/chat", getMessages);

// Authenticated fans: send messages.
router.post(
  "/matches/:id/chat",
  authenticateToken,
  sendMessage
);

// Authenticated fans and admins:
// Fans can delete their own messages within 5 minutes.
// Admins can delete any message at any time.
router.delete(
  "/chat/:id",
  authenticateToken,
  removeMessage
);

export default router;

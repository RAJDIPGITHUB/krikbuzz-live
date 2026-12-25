import { randomUUID } from "crypto";
import { prisma } from "../config/database";
import { redis } from "../config/redis";
import { broadcastChat } from "../websocket/socketHub";

const FAN_DELETE_WINDOW_MS = 5 * 60 * 1000;

const CHAT_RATE_LIMIT = 5;
const CHAT_RATE_WINDOW_MS = 10_000;

const CHAT_RATE_LIMIT_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

redis.call("ZREMRANGEBYSCORE", key, "-inf", now - window)

local count = redis.call("ZCARD", key)

if count >= limit then
  return 0
end

redis.call("ZADD", key, now, member)
redis.call("PEXPIRE", key, window)

return 1
`;

export async function enforceChatRateLimit(
  userId: string,
  matchId: string
): Promise<void> {
  const key = `krikbuzz:chat:rate:${matchId}:${userId}`;

  const now = Date.now();
  const member = `${now}:${randomUUID()}`;

  let result: unknown;

  try {
    result = await redis.eval(CHAT_RATE_LIMIT_SCRIPT, {
      keys: [key],
      arguments: [
        String(now),
        String(CHAT_RATE_WINDOW_MS),
        String(CHAT_RATE_LIMIT),
        member,
      ],
    });
  } catch (error) {
    console.error("Chat rate limiter Redis error:", error);
    throw new Error("CHAT_RATE_LIMIT_UNAVAILABLE");
  }

  if (Number(result) !== 1) {
    throw new Error("CHAT_RATE_LIMIT");
  }
}

export async function getChatHistory(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new Error("MATCH_NOT_FOUND");
  }

  const messages = await prisma.chatMessage.findMany({
    where: { matchId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 50,
  });

  return messages.reverse();
}

export async function createChatMessage(
  userId: string,
  matchId: string,
  text: string
) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new Error("MATCH_NOT_FOUND");
  }

  // Preserve duplicate-message protection.
  const recentMessages = await prisma.chatMessage.findMany({
    where: {
      userId,
      matchId,
      createdAt: {
        gte: new Date(Date.now() - 30_000),
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      text: true,
      createdAt: true,
    },
  });

  const duplicate = recentMessages.some(
    (message) =>
      message.text === text &&
      Date.now() - message.createdAt.getTime() < 30_000
  );

  if (duplicate) {
    throw new Error("DUPLICATE_MESSAGE");
  }

  const message = await prisma.chatMessage.create({
    data: {
      userId,
      matchId,
      text,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  broadcastChat(matchId, {
    type: "chat_message",
    message,
  });

  return message;
}

export async function deleteChatMessage(
  messageId: string,
  requestingUserId: string,
  requestingUserRole: "FAN" | "ADMIN"
) {
  const message = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: {
      id: true,
      userId: true,
      matchId: true,
      createdAt: true,
    },
  });

  if (!message) {
    throw new Error("MESSAGE_NOT_FOUND");
  }

  if (requestingUserRole !== "ADMIN") {
    if (message.userId !== requestingUserId) {
      throw new Error("NOT_MESSAGE_OWNER");
    }

    const ageInMilliseconds =
      Date.now() - message.createdAt.getTime();

    if (ageInMilliseconds > FAN_DELETE_WINDOW_MS) {
      throw new Error("DELETE_WINDOW_EXPIRED");
    }
  }

  await prisma.chatMessage.delete({
    where: { id: messageId },
  });

  broadcastChat(message.matchId, {
    type: "chat_deleted",
    messageId: message.id,
  });

  return {
    message: "Chat message deleted successfully.",
    messageId: message.id,
  };
}

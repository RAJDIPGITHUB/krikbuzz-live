const MAX_MESSAGE_LENGTH = 500;

const BLOCKED_WORDS = [
  "abusiveword1",
  "abusiveword2",
];

export interface ModerationResult {
  allowed: boolean;
  text: string;
  reason?: string;
}

export function moderateChatMessage(
  input: unknown
): ModerationResult {
  if (typeof input !== "string") {
    return {
      allowed: false,
      text: "",
      reason: "INVALID_MESSAGE",
    };
  }

  const text = input
    .normalize("NFKC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();

  if (!text) {
    return {
      allowed: false,
      text: "",
      reason: "EMPTY_MESSAGE",
    };
  }

  if (text.length > MAX_MESSAGE_LENGTH) {
    return {
      allowed: false,
      text: "",
      reason: "MESSAGE_TOO_LONG",
    };
  }

  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

  if (words.some((word) => BLOCKED_WORDS.includes(word))) {
    return {
      allowed: false,
      text: "",
      reason: "INAPPROPRIATE_CONTENT",
    };
  }

  return {
    allowed: true,
    text,
  };
}
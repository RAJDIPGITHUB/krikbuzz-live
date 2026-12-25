
import { prisma } from "../config/database";
import { redis } from "../config/redis";

interface GeminiClient {
  models: {
    generateContent(args: {
      model: string;
      contents: string;
      config?: {
        maxOutputTokens?: number;
      };
    }): Promise<{ text?: string }>;
  };
}

const MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const USER_QUESTION_LIMIT = 3;
const GLOBAL_QUESTION_LIMIT = 2;
const RATE_WINDOW_SECONDS = 60;
const QUOTA_COOLDOWN_SECONDS = 45;

let aiClientPromise: Promise<GeminiClient> | null = null;

async function getAIClient(): Promise<GeminiClient | null> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error("Gemini API key is not configured.");
    return null;
  }

  if (!aiClientPromise) {
    aiClientPromise = import("@google/genai").then(
      ({ GoogleGenAI }) =>
        new GoogleGenAI({ apiKey }) as unknown as GeminiClient
    );
  }

  return aiClientPromise;
}

async function enforceQuestionRateLimits(
  userId: string,
  usesAI: boolean
): Promise<void> {
  const userKey = `krikbuzz:qa:user:${userId}`;
  const globalKey = "krikbuzz:qa:global";

  const script = `
    local userCount = tonumber(redis.call("GET", KEYS[1]) or "0")
    local globalCount = tonumber(redis.call("GET", KEYS[2]) or "0")

    local userLimit = tonumber(ARGV[1])
    local globalLimit = tonumber(ARGV[2])
    local window = tonumber(ARGV[3])
    local usesAI = ARGV[4] == "1"

    if userCount >= userLimit then
      return 1
    end

    if usesAI and globalCount >= globalLimit then
      return 2
    end

    userCount = redis.call("INCR", KEYS[1])

    if userCount == 1 then
      redis.call("EXPIRE", KEYS[1], window)
    elseif redis.call("TTL", KEYS[1]) < 0 then
      redis.call("EXPIRE", KEYS[1], window)
    end

    if usesAI then
      globalCount = redis.call("INCR", KEYS[2])

      if globalCount == 1 then
        redis.call("EXPIRE", KEYS[2], window)
      elseif redis.call("TTL", KEYS[2]) < 0 then
        redis.call("EXPIRE", KEYS[2], window)
      end
    end

    return 0
  `;

  try {
    const result = Number(
      await redis.eval(script, {
        keys: [userKey, globalKey],
        arguments: [
          String(USER_QUESTION_LIMIT),
          String(GLOBAL_QUESTION_LIMIT),
          String(RATE_WINDOW_SECONDS),
          usesAI ? "1" : "0",
        ],
      })
    );

    if (result === 1) {
      throw new Error("QUESTION_RATE_LIMIT");
    }

    if (result === 2) {
      throw new Error("GLOBAL_AI_RATE_LIMIT");
    }

    if (result !== 0) {
      throw new Error("RATE_LIMIT_FAILED");
    }
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "QUESTION_RATE_LIMIT",
        "GLOBAL_AI_RATE_LIMIT",
        "RATE_LIMIT_FAILED",
      ].includes(error.message)
    ) {
      throw error;
    }

    console.error("Redis Q&A rate-limit failure:", error);
    throw new Error("RATE_LIMIT_FAILED");
  }
}

export async function askMatchQuestion(
  userId: string,
  matchId: string,
  question: string
) {
  // Fetch actual match information from PostgreSQL.
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      state: true,

      players: {
        select: {
          name: true,
          teamName: true,
        },
      },

      balls: {
        orderBy: {
          seq: "desc",
        },
        take: 12,
        include: {
          batter: {
            select: {
              name: true,
              teamName: true,
            },
          },
          bowler: {
            select: {
              name: true,
            },
          },
          dismissedPlayer: {
            select: {
              name: true,
            },
          },
        },
      },

      aiCommentaries: {
        orderBy: {
          createdAt: "desc",
        },
        take: 3,
      },
    },
  });

  if (!match) {
    throw new Error("MATCH_NOT_FOUND");
  }

  const state = match.state;

  const currentRuns = state?.currentRuns ?? 0;
  const wickets = state?.wickets ?? 0;
  const legalBalls = state?.legalBalls ?? 0;
  const innings = state?.currentInnings ?? 1;

  const overs =
    `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

  const runRate =
    legalBalls > 0
      ? (currentRuns / (legalBalls / 6)).toFixed(2)
      : "0.00";

  // Answer basic live-match questions deterministically.
  // These facts come directly from PostgreSQL.

  const normalizedQuestion = question
  .toLowerCase()
  .replace(/[?!.,]/g, " ")
  .replace(/\s+/g, " ")
  .trim();

const asksScore =
  /\b(current|live|present)\s+(?:match\s+)?score\b/.test(normalizedQuestion) ||
  /\bwhat(?:'s| is)\s+(?:the\s+)?(?:(?:current|live)\s+)?(?:match\s+)?score\b/.test(normalizedQuestion) ||
  /\b(?:match|team)\s+score\b/.test(normalizedQuestion) ||
  /\bhow many (?:runs|wickets)\b.{0,50}\b(scored|fallen|lost|made|have|has)\b/.test(normalizedQuestion);
const asksOvers =
  /\b(current|live|present)\s+overs?\b/.test(normalizedQuestion) ||
  /\bhow many overs\b.{0,40}\b(bowled|completed|played)\b/.test(normalizedQuestion) ||
  /\bwhat(?:'s| is)\s+the\s+current over\b/.test(normalizedQuestion) ||
  /\bballs bowled\b/.test(normalizedQuestion);

const asksRunRate =
  /\b(current|present|live)\s+(?:match\s+)?run\s*rate\b/.test(normalizedQuestion) ||
  /\bwhat(?:'s| is)\s+(?:the\s+)?current run\s*rate\b/.test(normalizedQuestion);

const asksInnings =
  /\b(which|what)\s+innings\s+(?:is\s+)?(?:currently\s+)?(?:being\s+played|in progress)\b/.test(normalizedQuestion) ||
  /\bcurrent innings\b/.test(normalizedQuestion) ||
  /\binnings number\b/.test(normalizedQuestion);

const asksStatus =
  /\b(match status|match state|is the match live|is this match live)\b/.test(normalizedQuestion);

const asksBasicMatchFact =
  asksScore ||
  asksOvers ||
  asksRunRate ||
  asksInnings ||
  asksStatus;

  if (!asksBasicMatchFact) {
  const cooldown = await redis.get(
    "krikbuzz:gemini:qa:cooldown"
  );

  if (cooldown) {
    throw new Error("GEMINI_COOLDOWN");
  }
}

await enforceQuestionRateLimits(
  userId,
  !asksBasicMatchFact
);

  if (asksBasicMatchFact) {
    const facts: string[] = [];

    if (asksScore) {
      facts.push(`Current score: ${currentRuns}/${wickets}`);
    }

    if (asksOvers) {
      facts.push(`Overs completed: ${overs}`);
    }

    if (asksRunRate) {
      facts.push(`Current run rate: ${runRate}`);
    }

    if (asksInnings) {
      facts.push(`Current innings: ${innings}`);
    }

    if (asksStatus) {
      facts.push(`Match status: ${match.status}`);
    }

    return {
      answer: facts.join(". ") + ".",
      match: {
        id: match.id,
        teamA: match.teamA,
        teamB: match.teamB,
        status: match.status,
        innings,
        score: `${currentRuns}/${wickets}`,
        overs,
        runRate,
      },
    };
  }

  // Only Gemini-dependent questions consume AI quota.
  // Deterministic answers above remain available during cooldown.

    const latestBall = match.balls[0];

  const recentBallHistory = [...match.balls]
    .reverse()
    .map((ball) => ({
      sequence: ball.seq,
      over: ball.overNumber,
      delivery: ball.deliveryNumber,
      batter: ball.batter.name,
      bowler: ball.bowler.name,
      batterRuns: ball.batterRuns,
      extras: ball.extras,
      totalRuns: ball.totalRuns,
      wicket: ball.isWicket,
      wicketType: ball.wicketType,
      dismissedPlayer: ball.dismissedPlayer?.name ?? null,
    }));

  const playerList = match.players.map(
    (player) => `${player.name} (${player.teamName})`
  );

  const latestCommentaries = match.aiCommentaries.map(
    (item) => item.text
  );

  const matchContext = {
    match: `${match.teamA} vs ${match.teamB}`,
    status: match.status,
    innings,
    score: `${currentRuns}/${wickets}`,
    overs,
    legalBalls,
    runRate,
    latestRecordedBatter: latestBall?.batter.name ?? "Unavailable",
    latestRecordedBowler: latestBall?.bowler.name ?? "Unavailable",
    battingTeam: latestBall?.batter.teamName ?? "Unavailable",
    players: playerList,
    recentDeliveries: recentBallHistory,
    recentAICommentaries: latestCommentaries,
  };

  const prompt = `
You are Krikbuzz AI, a cricket match assistant.

Answer the user's cricket question using ONLY the verified
match information provided below.

MATCH INFORMATION:
${JSON.stringify(matchContext, null, 2)}

USER QUESTION:
${question}

STRICT RULES:
1. Never invent scores, players, wickets, overs, or statistics.
2. Use only information present in the match information.
3. If the requested information is unavailable, clearly say so.
4. Do not assume that the latest recorded batter is the only
   player currently batting.
5. Do not invent a second batter or a batting partnership.
6. Do not invent a target, required runs, or remaining overs.
7. Distinguish between batter runs and total delivery runs.
8. Explain cricket terminology when useful.
9. Answer in a concise, friendly manner.
10. Maximum 120 words.

Return only the answer to the user's question.
`;

  try {
    const ai = await getAIClient();

    if (!ai) {
      throw new Error("AI_UNAVAILABLE");
    }

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        maxOutputTokens: 250,
      },
    });

    const answer = response.text?.trim();

    if (!answer) {
      throw new Error("EMPTY_AI_RESPONSE");
    }

    return {
      answer: answer.slice(0, 1500),
      match: {
        id: match.id,
        teamA: match.teamA,
        teamB: match.teamB,
        status: match.status,
        innings,
        score: `${currentRuns}/${wickets}`,
        overs,
        runRate,
      },
    };
  } catch (error: unknown) {
    const apiError = error as {
      status?: number;
      message?: string;
    };

    if (apiError.status === 429) {
      await redis.set(
        "krikbuzz:gemini:qa:cooldown",
        "1",
        { EX: QUOTA_COOLDOWN_SECONDS }
      );

      throw new Error("AI_QUOTA_EXCEEDED");
    }

    if (
      error instanceof Error &&
      [
        "AI_UNAVAILABLE",
        "EMPTY_AI_RESPONSE",
      ].includes(error.message)
    ) {
      throw error;
    }

    console.error(
      "AI question generation failed:",
      apiError.message || error
    );

    throw new Error("AI_GENERATION_FAILED");
  }
}


export interface CommentaryInput {
  teamA: string;
  teamB: string;
  batterName: string | null;
  bowlerName: string | null;
  playerNames: string[];
  innings: number;
  overNumber: number;
  deliveryNumber: number;
  batterRuns: number;
  totalRuns: number;
  extras: number;
  isWicket: boolean;
  wicketType?: string | null;
  currentRuns: number;
  currentWickets: number;
  legalBalls: number;
}

export type CommentaryResult = {
  text: string;
  source: "AI" | "FALLBACK";
};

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

const model =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const MIN_COMMENTARY_INTERVAL_MS = 3000;
const QUOTA_COOLDOWN_MS = 45000;

let aiClientPromise: Promise<GeminiClient> | null = null;
let lastCommentaryRequestAt = 0;
let commentaryRequestInProgress = false;
let quotaCooldownUntil = 0;

async function getAIClient(): Promise<GeminiClient | null> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) return null;

  if (!aiClientPromise) {
    aiClientPromise = import("@google/genai").then(
      ({ GoogleGenAI }) =>
        new GoogleGenAI({ apiKey }) as unknown as GeminiClient
    );
  }

  return aiClientPromise;
}

function generateFallbackCommentary(
  input: CommentaryInput
): string {
  if (input.isWicket) {
    const wicket = input.wicketType
      ? input.wicketType.replace(/_/g, " ").toLowerCase()
      : "a wicket";

    return `Wicket! ${wicket} in innings ${input.innings}. The score moves to ${input.currentRuns}/${input.currentWickets}.`;
  }

  if (input.batterRuns === 6) {
    return `Six! A maximum from the delivery. ${input.currentRuns}/${input.currentWickets} after ${input.overNumber}.${input.deliveryNumber}.`;
  }

  if (input.batterRuns === 4) {
    return `Four! A boundary from the batter. ${input.currentRuns}/${input.currentWickets} after ${input.overNumber}.${input.deliveryNumber}.`;
  }

  if (input.totalRuns === 0) {
    return `Dot ball. The bowler keeps the scoring down. ${input.currentRuns}/${input.currentWickets}.`;
  }

  if (input.extras > 0) {
    return `${input.totalRuns} run${input.totalRuns === 1 ? "" : "s"} from the delivery, including extras. The score is ${input.currentRuns}/${input.currentWickets}.`;
  }

  return `${input.totalRuns} run${input.totalRuns === 1 ? "" : "s"} from the delivery. The score is ${input.currentRuns}/${input.currentWickets}.`;
}

function containsPlayerName(
  commentary: string,
  playerNames: string[]
): boolean {
  const normalized = commentary.toLowerCase();
  const words = new Set(normalized.match(/[a-z]+/g) ?? []);

  return playerNames.some((name) => {
    const parts = name
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .filter((part) => part.length >= 4);

    return parts.some((part) => words.has(part));
  });
}
function validateAICommentary(
  commentary: string,
  input: CommentaryInput
): boolean {
  const text = commentary.trim();

  if (!text || text.length > 300) return false;

  // No player names or identifiable name parts.
  if (containsPlayerName(text, input.playerNames)) {
    return false;
  }

  // No invented scores, over numbers or delivery numbers.
  if (/\d/.test(text)) {
    return false;
  }

  const mentionsWicket =
    /\b(wicket|wickets|out|dismissed|dismissal)\b/i.test(text);

  if (input.isWicket && !mentionsWicket) {
    return false;
  }

  if (!input.isWicket && mentionsWicket) {
    return false;
  }

  const mentionsFour =
    /\b(four|boundary|boundaries)\b/i.test(text);

  const mentionsSix =
    /\b(six|sixer|maximum)\b/i.test(text);

  if (mentionsFour && input.batterRuns !== 4) {
    return false;
  }

  if (mentionsSix && input.batterRuns !== 6) {
    return false;
  }

  if (mentionsFour && mentionsSix) {
    return false;
  }

  // Do not allow the AI to invent shot types or fielding events.
  const unsupportedEvents = [
    /\bsweep(?:ed|ing)?\b/i,
    /\bedge(?:d|s)?\b/i,
    /\bcaught\b/i,
    /\bdiv(?:e|es|ed|ing)\b/i,
    /\bmisfield(?:ed|s)?\b/i,
    /\bappeal(?:ed|s|ing)?\b/i,
    /\bcelebrat(?:e|es|ed|ing)\b/i,
    /\bslip cordon\b/i,
    /\bcover drive\b/i,
    /\bpull shot\b/i,
    /\bcut shot\b/i,
  ];

  if (unsupportedEvents.some((pattern) => pattern.test(text))) {
    return false;
  }

  return true;
}

async function generateAICommentary(
  input: CommentaryInput
): Promise<string | null> {
  const now = Date.now();

  if (now < quotaCooldownUntil) {
  console.log("COMMENTARY FALLBACK: Gemini quota cooldown.");
  return null;
}

  if (
    now - lastCommentaryRequestAt <
    MIN_COMMENTARY_INTERVAL_MS
  ) {
    console.log("COMMENTARY FALLBACK: Request throttled.");
    return null;
  }

  if (commentaryRequestInProgress) {
  console.log("COMMENTARY FALLBACK: Previous Gemini request still running.");
  return null;
}

  commentaryRequestInProgress = true;
  lastCommentaryRequestAt = now;

  try {
    const ai = await getAIClient();

    if (!ai) return null;

    const prompt = `
You are a professional live cricket commentator.

Generate one short, engaging commentary sentence.

Verified match:
${input.teamA} vs ${input.teamB}

Verified delivery:
Innings: ${input.innings}
Over: ${input.overNumber}
Delivery: ${input.deliveryNumber}
Batter: ${input.batterName || "Unavailable"}
Bowler: ${input.bowlerName || "Unavailable"}
Batter runs: ${input.batterRuns}
Total delivery runs: ${input.totalRuns}
Extras: ${input.extras}
Wicket: ${input.isWicket}
Wicket type: ${input.wicketType || "None"}

Rules:
- Maximum 20 words.
- Do not mention any player names.
- Do not mention numerical scores or over numbers.
- Do not invent events, actions, field placements or player reactions.
- Do not claim a boundary unless batter runs are exactly 4 or 6.
- Do not claim a wicket unless a wicket occurred.
- Do not describe a boundary as a different number of runs.
- Describe only the verified delivery outcome.
- Return only one commentary sentence.
`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        maxOutputTokens: 60,
      },
    });

    const commentary = response.text
      ?.trim()
      .replace(/^["']|["']$/g, "");

    if (!commentary) return null;

    if (!validateAICommentary(commentary, input)) {
  console.warn(
    "AI commentary failed factual validation. Using fallback.",
    {
      commentary,
      batterRuns: input.batterRuns,
      totalRuns: input.totalRuns,
      extras: input.extras,
      isWicket: input.isWicket,
    }
  );
  return null;
}

console.log("AI commentary accepted:", commentary);

    return commentary;
  } catch (error: unknown) {
    const apiError = error as {
      status?: number;
      message?: string;
    };

    if (apiError.status === 429) {
      quotaCooldownUntil =
        Date.now() + QUOTA_COOLDOWN_MS;

      console.warn(
        "Gemini quota exceeded. Using fallback commentary."
      );
    } else {
      console.error(
        "Gemini commentary generation failed:",
        apiError.message || error
      );
    }

    return null;
  } finally {
    commentaryRequestInProgress = false;
  }
}

export async function generateBallCommentary(
  input: CommentaryInput
): Promise<CommentaryResult> {
  const aiText = await generateAICommentary(input);

  if (aiText) {
    return {
      text: aiText,
      source: "AI",
    };
  }

  return {
    text: generateFallbackCommentary(input),
    source: "FALLBACK",
  };
}

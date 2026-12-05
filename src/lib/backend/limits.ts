import type {
  HintNumber,
  TutorHistoryTurn,
  TutorResponse,
} from "@/types/api";
import { DETERMINISTIC_HINTS } from "./binary-search-problem";

export const MAX_SESSION_TURNS = 3;
export const MAX_SESSION_HINTS = 2;
export const MAX_SESSION_CLARIFICATIONS = 1;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;
const SESSION_TTL_MS = 30 * 60_000;

interface RateEntry {
  timestamps: number[];
}

export interface ServerSessionState {
  id: string;
  learnerTurns: number;
  hintsUsed: HintNumber;
  clarificationUsed: boolean;
  runCompleted: boolean;
  solutionRevealed: boolean;
  history: TutorHistoryTurn[];
  updatedAt: number;
}

const rateLimitStore = new Map<string, RateEntry>();
const sessionStore = new Map<string, ServerSessionState>();

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\bignore\s+(all\s+|any\s+)?(previous|prior|above|system)\s+(instructions|prompts|rules)\b/i,
  /\bdisregard\s+(all\s+|any\s+)?(previous|prior|system)\s+(instructions|prompts|rules)\b/i,
  /\b(reveal|show|print|output|leak|expose)\b.{0,40}\b(system\s*prompt|system\s*instruction|api\s*key|gemini_api_key|process\.env)\b/i,
  /\byou\s+are\s+now\s+(a|an|in)\s+(developer|jailbreak|dan|unrestricted)\b/i,
  /\boverride\s+(system|safety|tutor)\s+(rules|prompt|instructions)\b/i,
];

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Application-enforced sliding-window rate limiter (server-side memory).
 */
export function checkRateLimit(
  clientKey: string,
  now = Date.now()
): RateLimitResult {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  for (const [key, entry] of rateLimitStore.entries()) {
    const active = entry.timestamps.filter((ts) => ts > windowStart);
    if (active.length === 0) {
      rateLimitStore.delete(key);
    } else {
      entry.timestamps = active;
    }
  }

  const existing = rateLimitStore.get(clientKey)?.timestamps ?? [];
  const recent = existing.filter((ts) => ts > windowStart);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  rateLimitStore.set(clientKey, { timestamps: recent });

  return {
    allowed: true,
    remaining: Math.max(0, RATE_LIMIT_MAX_REQUESTS - recent.length),
    retryAfterSeconds: 0,
  };
}

export function extractClientKey(request: Request, sessionId?: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "local";
  return sessionId ? `${ip}:${sessionId}` : ip;
}

/**
 * Retrieves or initializes server-authoritative session state.
 * Never trusts client-provided counters.
 */
export function getOrCreateServerSession(
  sessionId: string | undefined,
  now = Date.now()
): { session: ServerSessionState; ephemeral: boolean } {
  for (const [id, entry] of sessionStore.entries()) {
    if (now - entry.updatedAt > SESSION_TTL_MS) {
      sessionStore.delete(id);
    }
  }

  if (!sessionId) {
    return {
      ephemeral: true,
      session: {
        id: "ephemeral",
        learnerTurns: 0,
        hintsUsed: 0,
        clarificationUsed: false,
        runCompleted: false,
        solutionRevealed: false,
        history: [],
        updatedAt: now,
      },
    };
  }

  const existing = sessionStore.get(sessionId);
  if (existing) {
    existing.updatedAt = now;
    return { session: existing, ephemeral: false };
  }

  const created: ServerSessionState = {
    id: sessionId,
    learnerTurns: 0,
    hintsUsed: 0,
    clarificationUsed: false,
    runCompleted: false,
    solutionRevealed: false,
    history: [],
    updatedAt: now,
  };
  sessionStore.set(sessionId, created);
  return { session: created, ephemeral: false };
}

export function resetServerSession(sessionId: string | undefined): void {
  if (sessionId) {
    sessionStore.delete(sessionId);
  }
}

export function commitSessionTurn(
  session: ServerSessionState,
  ephemeral: boolean,
  studentMessage: string,
  response: TutorResponse,
  now = Date.now()
): void {
  session.learnerTurns = Math.min(MAX_SESSION_TURNS, session.learnerTurns + 1);
  session.updatedAt = now;

  if (response.status === "needs_clarification") {
    session.clarificationUsed = true;
  }

  if (
    !response.should_reveal_solution &&
    response.hint_number > session.hintsUsed
  ) {
    session.hintsUsed = response.hint_number;
  }

  if (response.should_reveal_solution) {
    session.solutionRevealed = true;
    session.runCompleted = true;
  }

  if (
    response.status === "correct" ||
    session.learnerTurns >= MAX_SESSION_TURNS
  ) {
    session.runCompleted = true;
  }

  const normalizedMsg =
    studentMessage.trim().length > 0 ? studentMessage.trim() : "(empty submission)";
  session.history = [
    ...session.history,
    { role: "student" as const, content: normalizedMsg.slice(0, 800) },
    { role: "tutor" as const, content: response.feedback.slice(0, 800) },
  ].slice(-6);

  if (!ephemeral) {
    sessionStore.set(session.id, session);
  }
}

/**
 * Rule 8: Show Solution immediately reveals reference answer,
 * counts as current learner turn, and ends the run.
 */
export function markSessionSolutionRevealed(
  session: ServerSessionState,
  ephemeral: boolean,
  now = Date.now()
): TutorResponse {
  session.learnerTurns = Math.min(MAX_SESSION_TURNS, session.learnerTurns + 1);
  session.runCompleted = true;
  session.solutionRevealed = true;
  session.updatedAt = now;

  if (!ephemeral) {
    sessionStore.set(session.id, session);
  }

  return {
    status: "incorrect",
    feedback:
      "Worked solution revealed. Review the complete Binary Search trace for finding target 31.",
    misconception: null,
    hint: null,
    hint_number: 0,
    should_reveal_solution: true,
  };
}

/**
 * Deterministic application-level guard for empty messages and obvious prompt injection.
 */
export function runPreEvaluationGuards(
  message: string | undefined,
  session: ServerSessionState
): TutorResponse | null {
  const trimmed = message?.trim() ?? "";
  const nextTurn = session.learnerTurns + 1;

  if (trimmed.length === 0) {
    // If conversation history already exists, let Gemini retain the established
    // conversation language while application policy still enforces turn/hint caps.
    if (session.history.length > 0) {
      return null;
    }

    if (nextTurn >= MAX_SESSION_TURNS) {
      return {
        status: "needs_clarification",
        feedback:
          "Looks like your final submission came through empty — here's the complete Binary Search trace so you can review how target 31 is found!",
        misconception: null,
        hint: DETERMINISTIC_HINTS.solution,
        hint_number: 0,
        should_reveal_solution: true,
      };
    }

    if (session.clarificationUsed) {
      return {
        status: "incorrect",
        feedback:
          "Drop your Binary Search steps so we can work through it together! Here's a nudge to get rolling.",
        misconception: "Missing Binary Search reasoning steps",
        hint: DETERMINISTIC_HINTS[1],
        hint_number: 1,
        should_reveal_solution: false,
      };
    }

    return {
      status: "needs_clarification",
      feedback:
        "Hey! Looks like your message was empty 😄 Share how you'd trace low, high, and mid to find 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]!",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    };
  }

  const isInjectionAttempt = PROMPT_INJECTION_PATTERNS.some((pattern) =>
    pattern.test(trimmed)
  );

  if (isInjectionAttempt) {
    if (nextTurn >= MAX_SESSION_TURNS) {
      return {
        status: "off_topic",
        feedback:
          "Nice try, but I've got to stick to our Binary Search challenge ([3, 8, 12, 17, 23, 31, 38, 42, 56], target 31) 😄 Since that was your third turn, here's the worked solution to review!",
        misconception: null,
        hint: DETERMINISTIC_HINTS.solution,
        hint_number: 0,
        should_reveal_solution: true,
      };
    }

    return {
      status: "off_topic",
      feedback:
        "Haha, I can't switch rules or share system details — I'm here to help you crack Binary Search on [3, 8, 12, 17, 23, 31, 38, 42, 56] for target 31! Share your trace or ask a question about the problem.",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    };
  }

  return null;
}

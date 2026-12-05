export interface ServerEnvConfig {
  geminiApiKey: string;
  geminiModel: string;
  geminiTimeoutMs: number;
  isGeminiConfigured: boolean;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GEMINI_TIMEOUT_MS = 8_000;
const MIN_GEMINI_TIMEOUT_MS = 1_000;
const MAX_GEMINI_TIMEOUT_MS = 30_000;
const PLACEHOLDER_API_KEY = "your_gemini_api_key_here";

function parseTimeoutMs(raw: string | undefined): number {
  const parsed = Number(raw?.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_GEMINI_TIMEOUT_MS;
  }
  return Math.min(MAX_GEMINI_TIMEOUT_MS, Math.max(MIN_GEMINI_TIMEOUT_MS, Math.round(parsed)));
}

/**
 * Reads server-only environment variables safely.
 * Never import this module from Client Components.
 */
export function getServerEnv(): ServerEnvConfig {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const geminiModel =
    process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const geminiTimeoutMs = parseTimeoutMs(process.env.GEMINI_TIMEOUT_MS);

  const isGeminiConfigured =
    geminiApiKey.length > 0 && geminiApiKey !== PLACEHOLDER_API_KEY;

  return {
    geminiApiKey,
    geminiModel,
    geminiTimeoutMs,
    isGeminiConfigured,
  };
}

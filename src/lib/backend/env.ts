export interface ServerEnvConfig {
  geminiApiKey: string;
  geminiModel: string;
  isGeminiConfigured: boolean;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const PLACEHOLDER_API_KEY = "your_gemini_api_key_here";

/**
 * Reads server-only environment variables safely.
 * Never import this module from Client Components.
 */
export function getServerEnv(): ServerEnvConfig {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const geminiModel =
    process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  const isGeminiConfigured =
    geminiApiKey.length > 0 && geminiApiKey !== PLACEHOLDER_API_KEY;

  return {
    geminiApiKey,
    geminiModel,
    isGeminiConfigured,
  };
}

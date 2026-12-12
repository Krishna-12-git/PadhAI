/** Only an explicitly configured, non-hosted development runtime can use AI. */
export function localTutorEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return (env.NODE_ENV === "development" || env.NODE_ENV === "test")
    && env.PADHAI_DEPLOYMENT_MODE === "local-ai"
    && env.VERCEL === undefined && env.VERCEL_ENV === undefined && env.VERCEL_TARGET_ENV === undefined;
}

export function publicGeminiEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env.VERCEL === "1" && env.VERCEL_ENV === "production" &&
    env.VERCEL_TARGET_ENV === "production" && env.PADHAI_PUBLIC_GEMINI_ENABLED === "1";
}

export function publicGeminiRegion(headers: Pick<Headers, "get">): boolean {
  return publicGeminiEnabled() && headers.get("host") === "padh-ai-ashen.vercel.app" &&
    headers.get("x-vercel-ip-country") === "IN";
}

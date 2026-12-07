/** Only an explicitly configured, non-hosted development runtime can use AI. */
export function localTutorEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return (env.NODE_ENV === "development" || env.NODE_ENV === "test")
    && env.PADHAI_DEPLOYMENT_MODE === "local-ai"
    && env.VERCEL === undefined && env.VERCEL_ENV === undefined && env.VERCEL_TARGET_ENV === undefined;
}

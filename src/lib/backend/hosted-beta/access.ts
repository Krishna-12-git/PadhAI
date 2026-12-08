import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const betaCookie = "__Host-padhai-beta";
export const betaSessionSeconds = 8 * 60 * 60;
const digestPattern = /^[a-f0-9]{64}$/u;
const invitePattern = /^[A-Za-z0-9_-]{32,128}$/u;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("hex");

export function betaConfig(headers: Pick<Headers, "get">, env = process.env) {
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "preview" || env.VERCEL_TARGET_ENV === "production" ||
      env.PADHAI_BETA_ENABLED !== "1" || headers.get("host") !== env.PADHAI_BETA_HOST) return;
  const countries = env.PADHAI_BETA_COUNTRIES?.split(",").filter((country) => /^[A-Z]{2}$/u.test(country)) ?? [];
  const invites = env.PADHAI_BETA_INVITES?.split(",") ?? [];
  const { PADHAI_BETA_SESSION_KEY: sessionKey, PADHAI_BETA_QUOTA_URL: quotaUrl,
    PADHAI_BETA_QUOTA_SECRET: quotaSecret, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_WORKERS_AI_TOKEN: token } = env;
  if (!countries.length || !invites.length || invites.length > 20 || !invites.every((uid) => digestPattern.test(uid)) ||
      !sessionKey || sessionKey.length < 32 || !quotaSecret || quotaSecret.length < 32 || !token ||
      !account || !/^[a-f0-9]{32}$/iu.test(account) || !quotaUrl) return;
  let url;
  try { url = new URL(quotaUrl); } catch { return; }
  if (url.protocol !== "https:" || !url.hostname.endsWith(".workers.dev") || url.port || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) return;
  return { countries, invites, sessionKey, quotaUrl: url.origin, quotaSecret, account, token };
}

export type BetaConfig = NonNullable<ReturnType<typeof betaConfig>>;

export function betaRegion(headers: Pick<Headers, "get">, config: BetaConfig) {
  return config.countries.includes(headers.get("x-vercel-ip-country") ?? "");
}

export function redeemBetaInvite(code: string, config: BetaConfig, now = Date.now()) {
  if (!invitePattern.test(code)) return;
  const uid = hash(code);
  if (!config.invites.includes(uid)) return;
  const payload = `${uid}.${Math.floor(now / 1000) + betaSessionSeconds}`;
  return `${payload}.${sign(payload, config.sessionKey)}`;
}

export function betaIdentity(cookie: string | undefined, config: BetaConfig, now = Date.now()) {
  if (!cookie || cookie.length > 152) return;
  const [uid, expiration, signature, extra] = cookie.split(".");
  if (extra !== undefined || !digestPattern.test(uid ?? "") || !/^\d{10}$/u.test(expiration ?? "") ||
      !digestPattern.test(signature ?? "") || Number(expiration) <= Math.floor(now / 1000) ||
      !config.invites.includes(uid)) return;
  if (timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(`${uid}.${expiration}`, config.sessionKey), "hex"))) return uid;
}

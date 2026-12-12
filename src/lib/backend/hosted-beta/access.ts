import { isIP } from "node:net";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const betaCookie = "__Host-padhai-beta";
export const betaSessionSeconds = 8 * 60 * 60;
const digestPattern = /^[a-f0-9]{64}$/u;
const invitePattern = /^[A-Za-z0-9_-]{32,128}$/u;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("hex");

export function betaConfig(headers: Pick<Headers, "get">, env = process.env) {
  const publicBeta = env.VERCEL_ENV === "production" && env.VERCEL_TARGET_ENV === "production"
    && env.PADHAI_PUBLIC_BETA_ENABLED === "1";
  const inviteBeta = env.VERCEL_ENV === "preview" && env.VERCEL_TARGET_ENV !== "production"
    && env.PADHAI_BETA_ENABLED === "1";
  if (env.VERCEL !== "1" || (!inviteBeta && !publicBeta) || headers.get("host") !== env.PADHAI_BETA_HOST) return;
  const countries = env.PADHAI_BETA_COUNTRIES?.split(",").filter((country) => /^[A-Z]{2}$/u.test(country)) ?? [];
  const invites = env.PADHAI_BETA_INVITES?.split(",") ?? [];
  const { PADHAI_BETA_SESSION_KEY: sessionKey, PADHAI_BETA_QUOTA_URL: quotaUrl,
    PADHAI_BETA_QUOTA_SECRET: quotaSecret, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_WORKERS_AI_TOKEN: token } = env;
  const siteKey = env.PADHAI_TURNSTILE_SITE_KEY;
  const turnstileSecret = env.PADHAI_TURNSTILE_SECRET;
  const privacyEmail = publicBeta ? env.PADHAI_PUBLIC_PRIVACY_EMAIL?.trim() : undefined;
  if (!countries.length || (publicBeta ? !siteKey || !turnstileSecret || !privacyEmail ||
    !/^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/u.test(privacyEmail) || countries.some((country) => country !== "IN")
    : !invites.length || invites.length > 20 || !invites.every((uid) => digestPattern.test(uid))) ||
      !sessionKey || sessionKey.length < 32 || !quotaSecret || quotaSecret.length < 32 || !token ||
      !account || !/^[a-f0-9]{32}$/iu.test(account) || !quotaUrl) return;
  let url;
  try { url = new URL(quotaUrl); } catch { return; }
  if (url.protocol !== "https:" || !url.hostname.endsWith(".workers.dev") || url.port || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) return;
  return { countries, invites, sessionKey, quotaUrl: url.origin, quotaSecret, account, token, publicBeta, siteKey, turnstileSecret, privacyEmail };
}

export type BetaConfig = NonNullable<ReturnType<typeof betaConfig>>;

export function betaRegion(headers: Pick<Headers, "get">, config: BetaConfig) {
  return config.countries.includes(headers.get("x-vercel-ip-country") ?? "");
}

export function redeemBetaInvite(code: string, config: BetaConfig, now = Date.now()) {
  if (config.publicBeta || !invitePattern.test(code)) return;
  const uid = hash(code);
  if (!config.invites.includes(uid)) return;
  return betaSession(uid, config, now);
}

function betaSession(uid: string, config: BetaConfig, now: number) {
  const payload = `${uid}.${Math.floor(now / 1000) + betaSessionSeconds}`;
  return `${payload}.${sign(payload, config.sessionKey)}`;
}

export function publicBetaIdentity(headers: Pick<Headers, "get">, config: BetaConfig, now = Date.now()) {
  const ip = headers.get("x-vercel-forwarded-for")?.trim();
  const family = isIP(ip ?? "");
  if (!config.publicBeta || !ip || ip.includes("%") || !family) return;
  // Group IPv6 privacy addresses by their /64 without persisting the address.
  let bucket = ip;
  if (family === 6) {
    const normalized = new URL(`http://[${ip}]`).hostname.slice(1, -1);
    const [head, tail] = normalized.split("::");
    const prefix = head ? head.split(":") : [];
    if (tail !== undefined) {
      const suffix = tail ? tail.split(":") : [];
      prefix.push(...Array<string>(8 - prefix.length - suffix.length).fill("0"), ...suffix);
    }
    bucket = prefix.slice(0, 4).join(":");
  }
  return sign(`public-beta/${new Date(now).toISOString().slice(0, 10)}/${bucket}`, config.sessionKey);
}

export async function redeemPublicBeta(challenge: string, headers: Headers, config: BetaConfig) {
  const uid = publicBetaIdentity(headers, config);
  if (!uid || !config.turnstileSecret) return;
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3500),
    body: new URLSearchParams({ secret: config.turnstileSecret, response: challenge }),
  });
  if (!response.ok) return;
  const verified = await response.json();
  if (verified.success !== true || verified.hostname !== headers.get("host") || verified.action !== "join_beta") return;
  return betaSession(uid, config, Date.now());
}

export function betaIdentity(cookie: string | undefined, config: BetaConfig, now = Date.now(), headers?: Headers) {
  if (!cookie || cookie.length > 152) return;
  const [uid, expiration, signature, extra] = cookie.split(".");
  if (extra !== undefined || !digestPattern.test(uid ?? "") || !/^\d{10}$/u.test(expiration ?? "") ||
      !digestPattern.test(signature ?? "") || Number(expiration) <= Math.floor(now / 1000) ||
      (config.publicBeta ? !headers || publicBetaIdentity(headers, config, now) !== uid : !config.invites.includes(uid))) return;
  if (timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(`${uid}.${expiration}`, config.sessionKey), "hex"))) return uid;
}

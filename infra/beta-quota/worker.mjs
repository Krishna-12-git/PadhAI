const dailyLimit = 2500;
const fullReserve = 2342;
const leaseMs = 60_000;
const hourMs = 3_600_000;
const rateLimit = 6;
const hash = /^[a-f0-9]{64}$/u;
const requestId = /^[a-f0-9-]{36}$/u;
const empty = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

async function authorized(request, secret) {
  const value = request.headers.get("authorization");
  if (!secret || secret.length < 32 || !value?.startsWith("Bearer ") || value.length > 512) return false;
  const encode = new TextEncoder();
  const [left, right] = await Promise.all([value.slice(7), secret].map(async (item) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", encode.encode(item)))));
  return left.reduce((difference, byte, index) => difference | (byte ^ right[index]), 0) === 0;
}

const quotaWorker = {
  async fetch(request, env) {
    if (request.method !== "POST" || !await authorized(request, env.QUOTA_SECRET)) return empty(403);
    // A settlement may finish after the kill switch is thrown.
    return env.QUOTA.get(env.QUOTA.idFromName("global")).fetch(request);
  },
};

export default quotaWorker;

export class BetaQuota {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.enabled = env.BETA_ENABLED === "1";
    this.storage.sql.exec("CREATE TABLE IF NOT EXISTS quota (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), state TEXT NOT NULL)");
  }

  async fetch(request) {
    const reader = request.body?.getReader();
    if (!reader) return empty(400);
    const chunks = [];
    let total = 0;
    let data;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 512) {
          void reader.cancel().catch(() => {});
          return empty(413);
        }
        chunks.push(new TextDecoder().decode(value));
      }
      data = JSON.parse(chunks.join(""));
    } catch {
      return empty(400);
    } finally {
      reader.releaseLock();
    }
    if (!data || typeof data.id !== "string" || !requestId.test(data.id)) return empty(400);
    return this.storage.transactionSync(() => {
      const now = Date.now();
      const day = new Date(now).toISOString().slice(0, 10);
      const key = this.storage.sql.exec("SELECT state FROM quota WHERE singleton = 1").toArray()[0];
      const previous = key ? JSON.parse(key.state) : undefined;
      const state = previous?.day === day ? previous : { day, charged: 0, lease: null, users: {}, halted: previous?.halted === true };
      const save = () => this.storage.sql.exec("INSERT OR REPLACE INTO quota VALUES (1, ?)", JSON.stringify(state));
      if (data.day !== day) return empty(409);
      if (data.action === "reserve") {
        if (!this.enabled || state.halted) return empty(503);
        if (data.reserve !== fullReserve || typeof data.uid !== "string" || !hash.test(data.uid)) return empty(400);
        const recent = (state.users[data.uid] ?? []).filter((time) => time > now - hourMs);
        if (now % 86_400_000 > 86_400_000 - leaseMs || state.lease?.expires > now ||
            state.charged + fullReserve > dailyLimit || recent.length >= rateLimit) return empty(429);
        state.charged += fullReserve;
        state.lease = { id: data.id, expires: now + leaseMs };
        state.users[data.uid] = [...recent, now];
      } else if (state.lease?.id === data.id && data.action === "settle" &&
          Number.isInteger(data.used) && data.used >= 0 && data.used <= fullReserve) {
        state.charged -= fullReserve - data.used;
        state.lease = null;
      } else if (state.lease?.id === data.id && data.action === "halt") {
        state.halted = true;
      } else {
        return empty(409);
      }
      save();
      return empty(204);
    });
  }
}

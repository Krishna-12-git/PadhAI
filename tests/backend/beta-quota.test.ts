// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import worker, { BetaQuota } from "../../infra/beta-quota/worker.mjs";

let database: DatabaseSync;
let quota: BetaQuota;
const uid = "a".repeat(64);
const day = "2026-12-08";
const reserve = 2342;
const id = (index: number) => `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day + "T12:00:00Z"));
  database = new DatabaseSync(":memory:");
  quota = new BetaQuota({ storage: {
    sql: { exec: (sql: string, ...params: string[]) => {
      const statement = database.prepare(sql);
      const rows = statement.all(...params);
      return { toArray: () => rows };
    } },
    transactionSync: <T>(run: () => T) => {
      database.exec("BEGIN");
      try {
        const result = run();
        database.exec("COMMIT");
        return result;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  } }, { BETA_ENABLED: "1" });
});

afterEach(() => {
  database.close();
  vi.useRealTimers();
});

function command(action: string, index: number, fields: object) {
  return new Request("https://quota.example/", { method: "POST",
    body: JSON.stringify({ action, id: id(index), day, ...fields }) });
}

it("serializes competing reservations, settles once, and enforces per-user limits", async () => {
  const responses = await Promise.all([1, 2].map((i) => quota.fetch(command("reserve", i, { uid, reserve }))));
  expect(responses.map(({ status }) => status)).toEqual([204, 429]);
  expect((await quota.fetch(command("settle", 1, { used: 12 }))).status).toBe(204);
  expect((await quota.fetch(command("settle", 1, { used: 0 }))).status).toBe(409);
  for (let i = 2; i <= 6; i++) {
    expect((await quota.fetch(command("reserve", i, { uid, reserve }))).status).toBe(204);
    expect((await quota.fetch(command("settle", i, { used: 12 }))).status).toBe(204);
  }
  expect((await quota.fetch(command("reserve", 7, { uid, reserve }))).status).toBe(429);
  expect((await quota.fetch(command("reserve", 7, { uid: "b".repeat(64), reserve }))).status).toBe(204);
});

it("retains an unknown charge after lease expiry and refuses new dispatch", async () => {
  expect((await quota.fetch(command("reserve", 1, { uid, reserve }))).status).toBe(204);
  vi.advanceTimersByTime(65_000);
  expect((await quota.fetch(command("reserve", 2, { uid, reserve }))).status).toBe(429);
});

it("does not enter durable storage without a valid coordinator secret", async () => {
  const get = vi.fn();
  const response = await worker.fetch(new Request("https://quota.example/", { method: "POST" }), {
    QUOTA_SECRET: "q".repeat(40), QUOTA: { get },
  });
  expect(response.status).toBe(403);
  expect(get).not.toHaveBeenCalled();
});

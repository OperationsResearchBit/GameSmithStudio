// SPDX-License-Identifier: AGPL-3.0-or-later
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Premium = require("../src/premium");

const memStore = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; };
const reply = (ok, data) => async () => ({ ok, json: async () => data });

test("everything is unlocked while premium is disabled", () => {
  assert.strictEqual(Premium.create({ config: { enabled: false }, storage: memStore() }).isPremium(), true);
});

test("locked until a purchase is verified, then unlocked", async () => {
  const p = Premium.create({ config: { enabled: true, verifyUrl: "x" }, storage: memStore(), fetch: reply(true, { token: "t" }) });
  assert.strictEqual(p.isPremium(), false);
  await p.activate({ session_id: "cs_1" });
  assert.strictEqual(p.isPremium(), true);
});

test("a rejected purchase stays locked and reports the reason", async () => {
  const p = Premium.create({ config: { enabled: true, verifyUrl: "x" }, storage: memStore(), fetch: reply(false, { error: "not paid" }) });
  await assert.rejects(() => p.activate({ session_id: "cs_1" }), /not paid/);
  assert.strictEqual(p.isPremium(), false);
});

test("recheck clears an invalid token but survives being offline", async () => {
  const store = memStore();
  let p = Premium.create({ config: { enabled: true, verifyUrl: "x" }, storage: store, fetch: reply(true, { token: "t" }) });
  await p.activate({ key: "k" });
  p = Premium.create({ config: { enabled: true, verifyUrl: "x" }, storage: store, fetch: async () => { throw new Error("offline"); } });
  await p.recheck();
  assert.strictEqual(p.isPremium(), true);
  p = Premium.create({ config: { enabled: true, verifyUrl: "x" }, storage: store, fetch: reply(true, { valid: false }) });
  await p.recheck();
  assert.strictEqual(p.isPremium(), false);
});

async function loadWorker() {
  const tmp = path.join(os.tmpdir(), "gs-verify-" + process.pid + ".mjs");
  fs.copyFileSync(path.join(__dirname, "..", "worker", "verify.js"), tmp);
  return (await import(tmp)).default;
}

test("verify worker: paid Stripe session yields a token that validates", async () => {
  const worker = await loadWorker();
  const env = { ALLOWED_ORIGIN: "https://o", TOKEN_SECRET: "s3cret", STRIPE_SECRET_KEY: "sk_test" };
  const call = (body, origin) => worker.fetch({ method: "POST", headers: { get: () => origin || "https://o" }, json: async () => body }, env);
  global.fetch = async (url) => ({ ok: true, json: async () => ({ id: "cs_test_1", payment_status: url.includes("unpaid") ? "unpaid" : "paid" }) });
  const ok = await (await call({ session_id: "cs_test_1" })).json();
  assert.ok(ok.token);
  assert.deepStrictEqual(await (await call({ token: ok.token })).json(), { valid: true });
  assert.deepStrictEqual(await (await call({ token: ok.token + "x" })).json(), { valid: false });
  assert.strictEqual((await call({ session_id: "cs_unpaid" })).status, 402);
  assert.strictEqual((await call({ session_id: "cs_test_1" }, "https://evil")).status, 403);
  delete global.fetch;
});

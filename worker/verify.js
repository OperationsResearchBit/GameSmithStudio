// SPDX-License-Identifier: AGPL-3.0-or-later
// Cloudflare Worker that verifies a Stripe Checkout purchase WITHOUT webhooks.
// UNTESTED against live Stripe. Test in Stripe test mode first.
//
// Secrets:   STRIPE_SECRET_KEY (sk_...), TOKEN_SECRET (long random string)
// Variables: ALLOWED_ORIGIN (https://operationsresearchbit.github.io)
// Optional:  LICENSES (KV namespace) - manually issued license keys; put key -> "1"
//
// POST {session_id}  -> asks Stripe if the Checkout Session is paid -> {token}
// POST {key}         -> checks the LICENSES KV namespace             -> {token}
// POST {token}       -> {valid:true|false}
//
// Under the AGPL, if you modify and host this service, offer its source to its users.

const enc = new TextEncoder();
const TOKEN_DAYS = 365;

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function makeToken(env, subject) {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_DAYS * 86400;
  const body = exp + "." + subject.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);
  return body + "." + (await hmac(env.TOKEN_SECRET, body));
}

async function checkToken(env, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return false;
  const body = parts[0] + "." + parts[1];
  const expected = await hmac(env.TOKEN_SECRET, body);
  if (expected !== parts[2]) return false;
  return Number(parts[0]) > Date.now() / 1000;
}

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type"
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json" } });

    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (request.headers.get("Origin") !== env.ALLOWED_ORIGIN) return json({ error: "Forbidden" }, 403);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

    if (typeof body.token === "string") {
      return json({ valid: await checkToken(env, body.token) });
    }

    if (typeof body.session_id === "string" && /^cs_[A-Za-z0-9_]+$/.test(body.session_id)) {
      const res = await fetch("https://api.stripe.com/v1/checkout/sessions/" + body.session_id, {
        headers: { Authorization: "Bearer " + env.STRIPE_SECRET_KEY }
      });
      const session = await res.json();
      if (!res.ok) return json({ error: "Stripe could not find that purchase." }, 402);
      if (session.payment_status !== "paid") return json({ error: "That purchase is not paid." }, 402);
      return json({ token: await makeToken(env, session.id) });
    }

    if (typeof body.key === "string" && env.LICENSES) {
      const key = body.key.trim().slice(0, 80);
      if (key && (await env.LICENSES.get(key))) return json({ token: await makeToken(env, "key") });
      return json({ error: "Unknown license key." }, 402);
    }

    return json({ error: "Send session_id, key or token." }, 400);
  }
};

// SPDX-License-Identifier: AGPL-3.0-or-later
// Example Cloudflare Worker proxy for GameSmith Studio's AI panel. UNTESTED starting point.
// Secret: ANTHROPIC_API_KEY. Variables: ALLOWED_ORIGIN (e.g. https://operationsresearchbit.github.io), MODEL.
// Add Cloudflare rate limiting and an Anthropic spend limit before going public.
// Under the AGPL, if you modify and host this service you must offer its source to its users.

const SYSTEM = `You write game or simulation logic in a tiny pseudocode language that a diagram tool draws as flow charts. Output ONLY the program: no prose, no markdown fences.
Language rules:
- Top level holds only variable declarations (let hp = 10) and functions (fn name { ... }).
- Every program must define fn main { ... } as the entry point.
- Statements, one per line: do ACTION_NAME ; call function_name ; let x = 5 ; set x = x - 1 ; return ; if condition { ... } else { ... } ; else if is allowed ; while condition { ... }
- Names use letters, digits and underscores and never start with a digit. Declare a variable with let before using it.
- Values are integers, true and false. Operators: + - == != < <= > >= and or not, and brackets. No strings, no function arguments, no other loops.
- Comments start with //.
- Use UPPER_CASE for do actions (events like SPAWN_ENEMY) and lower_case for functions and variables.
- Aim for 6-10 small functions and give variables starting values so the diagram can show which branches are reachable.
Example:
let hp = 10
fn hit {
  do PLAY_SOUND
  set hp = hp - 3
}
fn main {
  call hit
  if hp <= 0 {
    do GAME_OVER
  }
}`;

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
    const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const prompt = str(body.prompt, 500);
    if (!prompt) return json({ error: "Missing prompt" }, 400);
    const previous = str(body.previous, 6000);
    const error = str(body.error, 500);

    const messages = [{ role: "user", content: "Write pseudocode game logic for: " + prompt }];
    if (previous) {
      messages.push({ role: "assistant", content: previous });
      messages.push({ role: "user", content: "That program failed to parse: " + error + "\nReply with the corrected program only." });
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({ model: env.MODEL, max_tokens: 1500, system: SYSTEM, messages })
    });
    const data = await res.json();
    if (!res.ok) return json({ error: (data.error && data.error.message) || "Upstream error" }, 502);
    const text = data.content.filter((b) => b.type === "text").map((b) => b.text).join("\n")
      .replace(/```[a-z]*\n?/gi, "").trim() + "\n";
    return json({ text });
  }
};

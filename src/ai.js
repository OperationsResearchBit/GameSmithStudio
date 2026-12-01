/* SPDX-License-Identifier: AGPL-3.0-or-later */
/*
 * GameSmith Studio - AI helper (browser). Turns a plain-English description
 * into pseudocode, validates it with the parser and asks the model to repair
 * it once if it does not parse.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GameSmithAI = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Check https://docs.claude.com for current model names before launch.
  const MODEL = "claude-sonnet-5-5";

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

  function clean(text) {
    return String(text).replace(/```[a-z]*\n?/gi, "").trim() + "\n";
  }

  async function request(payload, opts) {
    if (opts.proxyUrl) {
      const res = await fetch(opts.proxyUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Proxy error " + res.status);
      return clean(data.text);
    }
    if (!opts.apiKey) throw new Error("Paste your Anthropic API key first.");
    const messages = [{ role: "user", content: "Write pseudocode game logic for: " + payload.prompt }];
    if (payload.previous) {
      messages.push({ role: "assistant", content: payload.previous });
      messages.push({ role: "user", content: "That program failed to parse: " + payload.error + "\nReply with the corrected program only." });
    }
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": opts.apiKey,
        "anthropic-version": "2023-06-01",
        // Required by Anthropic for calls made directly from a browser.
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system: SYSTEM, messages })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || "API error " + res.status);
    return clean(data.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"));
  }

  /**
   * @param {string} prompt
   * @param {{apiKey?:string, proxyUrl?:string, validate?:(text:string)=>void}} opts
   * @returns {Promise<string>} program text that passed opts.validate
   */
  async function generate(prompt, opts) {
    opts = opts || {};
    const validate = opts.validate || (() => {});
    let text = await request({ prompt }, opts);
    try {
      validate(text);
      return text;
    } catch (err) {
      text = await request({ prompt, previous: text, error: err.message }, opts);
      validate(text); // a second failure is reported to the caller
      return text;
    }
  }

  return { MODEL, SYSTEM, clean, generate };
});

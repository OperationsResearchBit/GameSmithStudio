/* SPDX-License-Identifier: AGPL-3.0-or-later */
const test = require("node:test"); const assert = require("node:assert"); const I = require("../src/icons.js");
test("heal label gets a red cross and the text shifts", () => {
  const o = I.apply('<svg><text x="100" y="20" text-anchor="middle" font-size="12">heal()</text></svg>');
  assert.ok(o.includes("#d32f2f")); assert.ok(o.includes("data-icon")); assert.ok(!o.includes('x="100"'));
});
test("labels without a keyword are unchanged", () => {
  const s = '<svg><text x="1" y="2">main()</text></svg>'; assert.strictEqual(I.apply(s), s);
});
test("custom icons are sanitised", () => {
  I.setCustom({ zap2: '<script>x()</script><path d="M0 0" onclick="x()"/>' });
  const o = I.apply('<svg><text x="5" y="9">zap2()</text></svg>'); assert.ok(!/script|onclick/.test(o)); assert.ok(o.includes("<path"));
});
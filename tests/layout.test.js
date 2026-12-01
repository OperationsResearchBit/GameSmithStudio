// SPDX-License-Identifier: AGPL-3.0-or-later
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const P = require("../src/parser");
const L = require("../src/layout");
const R = require("../src/render");
const EX = require("../src/examples");

function inputs() {
  const out = [];
  Object.keys(EX).forEach((name) => {
    const { program, graph } = P.buildProgram(EX[name]);
    out.push(R.callGraphInput(graph));
    program.order.forEach((fn) => out.push(P.buildFlow(program, fn)));
  });
  return out;
}

test("no two nodes overlap and every edge is routed", () => {
  inputs().forEach((g) => {
    const lay = L.layout(g);
    lay.nodes.forEach((a, i) => lay.nodes.slice(i + 1).forEach((b) => {
      const overlap = Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
      assert.ok(!overlap, a.label + " overlaps " + b.label);
    }));
    lay.edges.forEach((e) => assert.ok(e.selfLoop || e.points.length >= 2));
    lay.nodes.forEach((n) => assert.ok(n.x - n.w / 2 >= 0 && n.x + n.w / 2 <= lay.width));
  });
});

test("cycles are broken instead of looping forever", () => {
  const lay = L.layout({
    nodes: [{ id: "a", label: "a", kind: "fn" }, { id: "b", label: "b", kind: "fn" }],
    edges: [{ from: "a", to: "b" }, { from: "b", to: "a" }, { from: "a", to: "a" }]
  });
  assert.ok(lay.edges.some((e) => e.reversed));
  assert.ok(lay.edges.some((e) => e.selfLoop));
});

test("rendered SVG is well-formed text containing every label", () => {
  inputs().forEach((g) => {
    const svg = R.render(L.layout(g), { title: "t" });
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"));
    g.nodes.forEach((n) => assert.ok(svg.includes(n.label.split(" ")[0].replace(/&/g, "&amp;")), n.label));
  });
});

test("labels are XML-escaped", () => {
  const svg = R.render(L.layout({ nodes: [{ id: "a", label: "x < y & z", kind: "decision" }], edges: [] }));
  assert.ok(svg.includes("x &lt; y &amp; z"));
});

test("worker proxy uses the same system prompt as the page", () => {
  const grab = (f) => fs.readFileSync(f, "utf8").match(/const SYSTEM = `([\s\S]*?)`;/)[1];
  assert.strictEqual(grab("worker/proxy.js"), grab("src/ai.js"));
});

test("AI helper repairs a bad first answer once", async () => {
  const AI = require("../src/ai");
  const answers = ["fn broken {", "fn main { do OK }"];
  global.fetch = async () => ({ ok: true, json: async () => ({ text: answers.shift() }) });
  const text = await AI.generate("x", { proxyUrl: "http://proxy", validate: (t) => P.buildProgram(t) });
  assert.ok(text.includes("OK"));
  delete global.fetch;
});

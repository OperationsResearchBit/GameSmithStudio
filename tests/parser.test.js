// SPDX-License-Identifier: AGPL-3.0-or-later
const test = require("node:test");
const assert = require("node:assert");
const P = require("../src/parser");
const EX = require("../src/examples");

const flowOf = (src, fn, ov) => P.buildFlow(P.buildProgram(src).program, fn || "main", ov);
const dead = (flow) => flow.nodes.filter((n) => !n.reachable).map((n) => n.label);

test("every bundled example parses and every function charts", () => {
  Object.keys(EX).forEach((name) => {
    const { program } = P.buildProgram(EX[name]);
    program.order.forEach((fn) => assert.ok(P.buildFlow(program, fn).nodes.length >= 2, name + "/" + fn));
  });
});

test("lexer rejects odd characters and digit-leading names", () => {
  assert.throws(() => P.lex("fn main { @ }"), /Unexpected character/);
  assert.throws(() => P.lex("let 1abc = 2"), /cannot start with a digit/);
});

test("errors carry line numbers", () => {
  assert.throws(() => P.buildProgram("fn main {\n  call nothing\n}"), (e) => e.line === 2 && /never defined/.test(e.message));
  assert.throws(() => P.buildProgram("fn main {\n  do X\n"), (e) => e.line === 1 && /never closed/.test(e.message));
  assert.throws(() => P.buildProgram("fn other { }"), /No entry point/);
  assert.throws(() => P.buildProgram("fn main { set x = 1 }"), /declare it first/);
  assert.throws(() => P.buildProgram("fn main { } fn main { }"), /already defined/);
});

test("call graph: conditional, recursive and unused functions", () => {
  const { graph } = P.buildProgram(EX["Recursion + unused code"]);
  const rec = graph.edges.find((e) => e.from === "countdown" && e.to === "countdown");
  assert.ok(rec.recursive && rec.conditional);
  assert.strictEqual(graph.nodes.find((n) => n.id === "unused").reachable, false);
  assert.strictEqual(graph.nodes.find((n) => n.id === "main").entry, true);
});

test("mutual recursion is detected", () => {
  const { graph } = P.buildProgram("fn a { call b }\nfn b { call a }\nfn main { call a }");
  assert.ok(graph.edges.some((e) => e.recursive));
});

test("static values decide which branch is reachable, and overrides change it", () => {
  const src = "let hp = 3\nfn main {\n  if hp > 5 {\n    do BIG\n  } else {\n    do SMALL\n  }\n}";
  assert.deepStrictEqual(dead(flowOf(src)), ["BIG"]);
  assert.deepStrictEqual(dead(flowOf(src, "main", { hp: 9 })), ["SMALL"]);
});

test("unknown values keep both branches reachable", () => {
  const src = "let a = 1\nfn bump { set a = a + 1 }\nfn main {\n  call bump\n  if a > 5 { do X } else { do Y }\n}";
  assert.deepStrictEqual(dead(flowOf(src)), []);
});

test("a global changed by a callee makes a loop exit reachable", () => {
  const src = "let n = 2\nfn dec { set n = n - 1 }\nfn main {\n  while n > 0 { call dec }\n  do DONE\n}";
  assert.deepStrictEqual(dead(flowOf(src)), []);
});

test("while loops get a back edge; return skips later code", () => {
  const f = flowOf("let n = 2\nfn main {\n  while n > 0 { set n = n - 1 }\n  return\n  do NEVER\n}");
  assert.ok(f.edges.some((e) => e.back));
  assert.ok(!f.nodes.some((n) => n.label === "NEVER"));
});

test("expression evaluation", () => {
  const ev = (src) => P.evalExpr(P.parse("let v = " + src).globals[0].expr, {});
  assert.strictEqual(ev("1 + 2 - 5"), -2);
  assert.strictEqual(ev("not (1 < 2) or 3 >= 3"), true);
  assert.strictEqual(ev("true and false"), false);
});

/* SPDX-License-Identifier: AGPL-3.0-or-later */
/*
 * GameSmith Studio - language front end (original implementation).
 *
 *   source --lex--> tokens --parse--> AST --validate--> checked program
 *   checked program --buildCallGraph--> call graph
 *   checked program --buildFlow-------> flow chart for one function
 *
 * Runs in the browser (window.GameSmithParser) and in Node (require).
 * Language reference: docs/SYNTAX.md. Design notes: docs/ARCHITECTURE.md.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GameSmithParser = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ENTRY = "main";

  class GameSmithError extends Error {
    constructor(message, line, col) {
      super(line ? "Line " + line + ": " + message : message);
      this.name = "GameSmithError";
      this.rawMessage = message;
      this.line = line || null;
      this.col = col || null;
    }
  }

  /* ------------------------------ lexer ------------------------------ */
  const KEYWORDS = new Set([
    "fn", "do", "call", "let", "set", "if", "else", "while", "return",
    "and", "or", "not", "true", "false"
  ]);
  const TWO_CHAR_OPS = ["==", "!=", "<=", ">="];
  const ONE_CHAR_OPS = "{}()=<>+-";

  function lex(src) {
    const tokens = [];
    let i = 0, line = 1, col = 1;
    const push = (type, value, l, c) => tokens.push({ type, value, line: l, col: c });

    while (i < src.length) {
      const ch = src[i];
      if (ch === "\n") { line++; col = 1; i++; continue; }
      if (/\s/.test(ch)) { i++; col++; continue; }
      if (ch === "/" && src[i + 1] === "/") {
        while (i < src.length && src[i] !== "\n") { i++; col++; }
        continue;
      }
      const l = line, c = col;
      if (/[A-Za-z_]/.test(ch)) {
        let j = i;
        while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
        const word = src.slice(i, j);
        push(KEYWORDS.has(word) ? "kw" : "id", word, l, c);
        col += j - i; i = j;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        let j = i;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
        if (j < src.length && /[A-Za-z_]/.test(src[j])) {
          throw new GameSmithError("Names cannot start with a digit", l, c);
        }
        push("num", parseInt(src.slice(i, j), 10), l, c);
        col += j - i; i = j;
        continue;
      }
      const two = src.slice(i, i + 2);
      if (TWO_CHAR_OPS.indexOf(two) !== -1) { push("op", two, l, c); i += 2; col += 2; continue; }
      if (ONE_CHAR_OPS.indexOf(ch) !== -1) { push("op", ch, l, c); i++; col++; continue; }
      throw new GameSmithError("Unexpected character '" + ch + "'", l, c);
    }
    tokens.push({ type: "eof", value: "end of file", line, col });
    return tokens;
  }

  function describe(tok) {
    return tok.type === "eof" ? "the end of the file" : "'" + tok.value + "'";
  }

  /* --------------------- parser (recursive descent) ------------------ */
  /*
   *   program := (fn | let)*
   *   fn      := "fn" ID block
   *   block   := "{" stmt* "}"
   *   stmt    := do | call | let | set | if | while | return
   *   expr    := or ; or := and ("or" and)* ; and := not ("and" not)*
   *   not     := "not" not | cmp
   *   cmp     := sum (("=="|"!="|"<"|"<="|">"|">=") sum)?
   *   sum     := primary (("+"|"-") primary)*
   *   primary := NUM | true | false | ID | "(" expr ")" | "-" primary
   */
  const CMP_OPS = ["==", "!=", "<", "<=", ">", ">="];

  function parse(source) {
    const toks = lex(String(source));
    let p = 0;
    const peek = () => toks[p];
    const next = () => toks[p++];
    const isOp = (v) => peek().type === "op" && peek().value === v;
    const isKw = (v) => peek().type === "kw" && peek().value === v;
    const fail = (msg, tok) => { throw new GameSmithError(msg, tok.line, tok.col); };

    function expectOp(v, context) {
      const t = peek();
      if (!(t.type === "op" && t.value === v)) {
        fail("Expected '" + v + "'" + (context ? " " + context : "") + " but found " + describe(t), t);
      }
      return next();
    }
    function expectId(what) {
      const t = peek();
      if (t.type !== "id") fail("Expected " + what + " but found " + describe(t), t);
      return next();
    }

    function parseOr() {
      let left = parseAnd();
      while (isKw("or")) { next(); left = { type: "bin", op: "or", left, right: parseAnd() }; }
      return left;
    }
    function parseAnd() {
      let left = parseNot();
      while (isKw("and")) { next(); left = { type: "bin", op: "and", left, right: parseNot() }; }
      return left;
    }
    function parseNot() {
      if (isKw("not")) { next(); return { type: "not", arg: parseNot() }; }
      return parseCmp();
    }
    function parseCmp() {
      const left = parseSum();
      const t = peek();
      if (t.type === "op" && CMP_OPS.indexOf(t.value) !== -1) {
        next();
        return { type: "bin", op: t.value, left, right: parseSum() };
      }
      return left;
    }
    function parseSum() {
      let left = parsePrimary();
      while (isOp("+") || isOp("-")) {
        const op = next().value;
        left = { type: "bin", op, left, right: parsePrimary() };
      }
      return left;
    }
    function parsePrimary() {
      const t = peek();
      if (t.type === "num") { next(); return { type: "num", value: t.value }; }
      if (t.type === "kw" && (t.value === "true" || t.value === "false")) {
        next(); return { type: "bool", value: t.value === "true" };
      }
      if (t.type === "id") { next(); return { type: "var", name: t.value, line: t.line, col: t.col }; }
      if (t.type === "op" && t.value === "(") {
        next();
        const e = parseOr();
        expectOp(")", "to close the bracket");
        return e;
      }
      if (t.type === "op" && t.value === "-") { next(); return { type: "neg", arg: parsePrimary() }; }
      return fail("Expected a value (number, true, false or a variable) but found " + describe(t), t);
    }

    function parseBlock() {
      const open = expectOp("{", "to start a block");
      const body = [];
      while (!isOp("}")) {
        if (peek().type === "eof") fail("This '{' is never closed (missing '}')", open);
        body.push(parseStmt());
      }
      next();
      return body;
    }

    function parseStmt() {
      const t = peek();
      if (t.type !== "kw") {
        fail("Expected a statement (do, call, let, set, if, while, return) but found " + describe(t), t);
      }
      switch (t.value) {
        case "do": {
          next();
          const id = expectId("an action name after 'do'");
          return { type: "do", name: id.value, line: id.line };
        }
        case "call": {
          next();
          const id = expectId("a function name after 'call'");
          return { type: "call", name: id.value, line: id.line, col: id.col };
        }
        case "let":
        case "set": {
          next();
          const id = expectId("a variable name after '" + t.value + "'");
          expectOp("=", "after the variable name");
          return { type: t.value, name: id.value, expr: parseOr(), line: id.line, col: id.col };
        }
        case "if": {
          next();
          const cond = parseOr();
          const then = parseBlock();
          let els = null;
          if (isKw("else")) {
            next();
            els = isKw("if") ? [parseStmt()] : parseBlock();
          }
          return { type: "if", cond, then, else: els, line: t.line };
        }
        case "while": {
          next();
          const cond = parseOr();
          return { type: "while", cond, body: parseBlock(), line: t.line };
        }
        case "return":
          next();
          return { type: "return", line: t.line };
        default:
          return fail("'" + t.value + "' cannot start a statement here", t);
      }
    }

    const program = { functions: {}, order: [], globals: [] };
    while (peek().type !== "eof") {
      const t = peek();
      if (isKw("fn")) {
        next();
        const id = expectId("a function name after 'fn'");
        if (program.functions[id.value]) fail("Function '" + id.value + "' is already defined", id);
        program.functions[id.value] = { name: id.value, body: parseBlock(), line: id.line };
        program.order.push(id.value);
      } else if (isKw("let")) {
        next();
        const id = expectId("a variable name after 'let'");
        expectOp("=", "after the variable name");
        program.globals.push({ type: "let", name: id.value, expr: parseOr(), line: id.line, col: id.col });
      } else {
        fail("Expected 'fn' or 'let' at the top level but found " + describe(t), t);
      }
    }
    return program;
  }

  /* ---------------------------- AST helpers -------------------------- */
  function exprToString(e) {
    switch (e.type) {
      case "num": return String(e.value);
      case "bool": return String(e.value);
      case "var": return e.name;
      case "neg": return "-" + exprToString(e.arg);
      case "not": return "not " + exprToString(e.arg);
      case "bin": return exprToString(e.left) + " " + e.op + " " + exprToString(e.right);
      default: return "?";
    }
  }

  function exprVars(e, out) {
    switch (e.type) {
      case "var": out.push(e); break;
      case "neg": case "not": exprVars(e.arg, out); break;
      case "bin": exprVars(e.left, out); exprVars(e.right, out); break;
      default: break;
    }
    return out;
  }

  /** Visit statements in source order, descending into blocks. */
  function walk(stmts, visit) {
    stmts.forEach((s) => {
      visit(s);
      if (s.type === "if") { walk(s.then, visit); if (s.else) walk(s.else, visit); }
      if (s.type === "while") walk(s.body, visit);
    });
  }

  /* ----------------------------- validation -------------------------- */
  function validate(program) {
    if (!program.functions[ENTRY]) {
      throw new GameSmithError("No entry point. Add a function named 'main':  fn main { ... }");
    }
    const checkExpr = (e, declared) => {
      exprVars(e, []).forEach((v) => {
        if (!declared.has(v.name)) {
          throw new GameSmithError("Variable '" + v.name + "' is used but was never declared with 'let'", v.line, v.col);
        }
      });
    };

    const globals = new Set();
    program.globals.forEach((g) => {
      checkExpr(g.expr, globals);
      if (globals.has(g.name)) throw new GameSmithError("Variable '" + g.name + "' is already declared", g.line, g.col);
      globals.add(g.name);
    });

    program.order.forEach((name) => {
      const declared = new Set(globals);
      walk(program.functions[name].body, (s) => {
        if (s.type === "call" && !program.functions[s.name]) {
          throw new GameSmithError("Function '" + s.name + "' is called but never defined", s.line, s.col);
        }
        if (s.type === "let") {
          checkExpr(s.expr, declared);
          if (declared.has(s.name)) throw new GameSmithError("Variable '" + s.name + "' is already declared", s.line, s.col);
          declared.add(s.name);
        } else if (s.type === "set") {
          if (!declared.has(s.name)) {
            throw new GameSmithError("Cannot set '" + s.name + "': declare it first with 'let'", s.line, s.col);
          }
          checkExpr(s.expr, declared);
        } else if (s.type === "if" || s.type === "while") {
          checkExpr(s.cond, declared);
        }
      });
    });
    return program;
  }

  /* ----------------- evaluation with unknown (null) values ----------- */
  function evalExpr(e, env) {
    switch (e.type) {
      case "num": case "bool": return e.value;
      case "var": return env[e.name] === undefined ? null : env[e.name];
      case "neg": {
        const v = evalExpr(e.arg, env);
        return typeof v === "number" ? -v : null;
      }
      case "not": {
        const v = evalExpr(e.arg, env);
        return typeof v === "boolean" ? !v : null;
      }
      case "bin": {
        const a = evalExpr(e.left, env);
        const b = evalExpr(e.right, env);
        if (e.op === "and") {
          if (a === false || b === false) return false;
          return a === true && b === true ? true : null;
        }
        if (e.op === "or") {
          if (a === true || b === true) return true;
          return a === false && b === false ? false : null;
        }
        if (a === null || b === null) return null;
        if (e.op === "==") return a === b;
        if (e.op === "!=") return a !== b;
        if (typeof a !== "number" || typeof b !== "number") return null;
        switch (e.op) {
          case "<": return a < b;
          case "<=": return a <= b;
          case ">": return a > b;
          case ">=": return a >= b;
          case "+": return a + b;
          case "-": return a - b;
          default: return null;
        }
      }
      default: return null;
    }
  }

  /* ----------------------------- call graph -------------------------- */
  function buildCallGraph(program) {
    const sites = {};
    program.order.forEach((name) => {
      sites[name] = [];
      const visit = (stmts, guard) => {
        stmts.forEach((s) => {
          if (s.type === "call") sites[name].push({ to: s.name, guard });
          else if (s.type === "if") {
            visit(s.then, exprToString(s.cond));
            if (s.else) visit(s.else, "not (" + exprToString(s.cond) + ")");
          } else if (s.type === "while") visit(s.body, "while " + exprToString(s.cond));
        });
      };
      visit(program.functions[name].body, null);
    });

    // One edge per caller->callee pair; conditional only if every call site is guarded.
    const edges = [];
    program.order.forEach((from) => {
      const byTarget = {};
      const targets = [];
      sites[from].forEach((s) => {
        if (!byTarget[s.to]) {
          byTarget[s.to] = { from, to: s.to, conditional: true, condition: null };
          targets.push(s.to);
        }
        const e = byTarget[s.to];
        if (s.guard === null) e.conditional = false;
        else if (e.condition === null) e.condition = s.guard;
      });
      targets.forEach((to) => {
        const e = byTarget[to];
        if (!e.conditional) e.condition = null;
        edges.push(e);
      });
    });

    // Reachability from main.
    const reachable = { [ENTRY]: true };
    const queue = [ENTRY];
    while (queue.length) {
      const cur = queue.shift();
      edges.filter((e) => e.from === cur).forEach((e) => {
        if (!reachable[e.to]) { reachable[e.to] = true; queue.push(e.to); }
      });
    }

    // Recursion: an edge that points back to a function still being explored.
    const state = {};
    const dfs = (name) => {
      state[name] = 1;
      edges.filter((e) => e.from === name).forEach((e) => {
        if (state[e.to] === 1) e.recursive = true;
        else if (state[e.to] === undefined) dfs(e.to);
      });
      state[name] = 2;
    };
    [ENTRY].concat(program.order).forEach((n) => { if (state[n] === undefined) dfs(n); });
    edges.forEach((e) => { e.recursive = !!e.recursive; });

    const nodes = program.order.map((name) => ({
      id: name, label: name + "()", kind: "fn", entry: name === ENTRY, reachable: !!reachable[name]
    }));
    return { nodes, edges };
  }

  /* ------------------------ flow chart of a function ----------------- */
  function evalGlobals(program, overrides) {
    const env = {};
    program.globals.forEach((g) => {
      env[g.name] = overrides[g.name] !== undefined ? overrides[g.name] : evalExpr(g.expr, env);
    });
    return env;
  }

  function mergeEnvs(target, envs) {
    if (!envs.length) return;
    const keys = {};
    envs.forEach((e) => Object.keys(e).forEach((k) => { keys[k] = true; }));
    Object.keys(keys).forEach((k) => {
      const first = envs[0][k] === undefined ? null : envs[0][k];
      target[k] = envs.every((e) => (e[k] === undefined ? null : e[k]) === first) ? first : null;
    });
  }

  /** Which global variables can each function change (directly or through calls)? */
  function globalWrites(program) {
    if (program._writes) return program._writes;
    const globals = new Set(program.globals.map((g) => g.name));
    const direct = {}, calls = {};
    program.order.forEach((name) => {
      direct[name] = new Set();
      calls[name] = new Set();
      walk(program.functions[name].body, (s) => {
        if (s.type === "set" && globals.has(s.name)) direct[name].add(s.name);
        if (s.type === "call") calls[name].add(s.name);
      });
    });
    let changed = true;
    while (changed) {
      changed = false;
      program.order.forEach((name) => {
        calls[name].forEach((callee) => {
          direct[callee].forEach((v) => {
            if (!direct[name].has(v)) { direct[name].add(v); changed = true; }
          });
        });
      });
    }
    program._writes = direct;
    return direct;
  }

  /** Names a block may change: its own set/let statements plus globals changed by called functions. */
  function blockWrites(program, stmts) {
    const writes = globalWrites(program);
    const names = [];
    walk(stmts, (s) => {
      if (s.type === "set" || s.type === "let") names.push(s.name);
      if (s.type === "call") writes[s.name].forEach((v) => names.push(v));
    });
    return names;
  }

  /**
   * @returns {{nodes, edges, variables, fn}}  node.kind is one of
   *   start | stop | action | call | assign | decision
   */
  function buildFlow(program, fnName, overrides) {
    overrides = overrides || {};
    const fn = program.functions[fnName];
    if (!fn) throw new GameSmithError("Unknown function '" + fnName + "'");

    const env = evalGlobals(program, overrides);
    const variables = Object.assign({}, env);
    const nodes = [];
    const edges = [];
    const returns = [];
    let counter = 0;

    const mk = (kind, label, extra) => {
      const n = Object.assign({ id: "n" + counter++, kind, label, reachable: false }, extra || {});
      nodes.push(n);
      return n;
    };
    const link = (preds, node) => {
      preds.forEach((p) => edges.push({ from: p.id, to: node.id, label: p.label || "", reachable: p.reachable }));
      node.reachable = preds.some((p) => p.reachable);
    };
    const after = (node) => [{ id: node.id, reachable: node.reachable }];

    function emit(stmts, preds, scope) {
      for (let i = 0; i < stmts.length; i++) {
        if (preds.length === 0) break; // code after 'return' is not drawn
        const s = stmts[i];
        switch (s.type) {
          case "do": {
            const n = mk("action", s.name);
            link(preds, n); preds = after(n);
            break;
          }
          case "call": {
            const n = mk("call", s.name + "()");
            link(preds, n); preds = after(n);
            globalWrites(program)[s.name].forEach((v) => { scope[v] = null; });
            break;
          }
          case "let":
          case "set": {
            let value = evalExpr(s.expr, scope);
            if (s.type === "let") {
              if (overrides[s.name] !== undefined) value = overrides[s.name];
              variables[s.name] = value;
            }
            scope[s.name] = value;
            const n = mk("assign", (s.type === "let" ? "let " : "") + s.name + " = " + exprToString(s.expr));
            link(preds, n); preds = after(n);
            break;
          }
          case "return": {
            returns.push.apply(returns, preds);
            preds = [];
            break;
          }
          case "if": {
            const val = evalExpr(s.cond, scope);
            const d = mk("decision", exprToString(s.cond), { evaluates: val });
            link(preds, d);
            const thenReach = d.reachable && val !== false;
            const elseReach = d.reachable && val !== true;
            const thenScope = Object.assign({}, scope);
            const elseScope = Object.assign({}, scope);
            const thenExit = emit(s.then, [{ id: d.id, label: "yes", reachable: thenReach }], thenScope);
            const elseExit = s.else
              ? emit(s.else, [{ id: d.id, label: "no", reachable: elseReach }], elseScope)
              : [{ id: d.id, label: "no", reachable: elseReach }];
            preds = thenExit.concat(elseExit);
            const live = [];
            if (thenReach && thenExit.length) live.push(thenScope);
            if (elseReach && elseExit.length) live.push(elseScope);
            mergeEnvs(scope, live);
            break;
          }
          case "while": {
            const assigned = blockWrites(program, s.body);
            const headScope = Object.assign({}, scope);
            assigned.forEach((name) => { headScope[name] = null; }); // may change every lap
            const val = evalExpr(s.cond, headScope);
            const d = mk("decision", "while " + exprToString(s.cond), { evaluates: val, loop: true });
            link(preds, d);
            const bodyReach = d.reachable && val !== false;
            const exitReach = d.reachable && val !== true;
            const bodyExit = emit(s.body, [{ id: d.id, label: "yes", reachable: bodyReach }], Object.assign({}, headScope));
            bodyExit.forEach((p) => edges.push({ from: p.id, to: d.id, label: "repeat", reachable: p.reachable, back: true }));
            preds = [{ id: d.id, label: "no", reachable: exitReach }];
            assigned.forEach((name) => { scope[name] = null; });
            break;
          }
          default:
            break;
        }
      }
      return preds;
    }

    const start = mk("start", "START", { reachable: true });
    const exits = emit(fn.body, [{ id: start.id, reachable: true }], env);
    const stop = mk("stop", "STOP");
    link(exits.concat(returns), stop);
    return { nodes, edges, variables, fn: fnName };
  }

  /** Editor text -> { program, graph }. Throws GameSmithError. */
  function buildProgram(text) {
    const program = validate(parse(text));
    return { program, graph: buildCallGraph(program) };
  }

  return {
    ENTRY, GameSmithError, lex, parse, validate, evalExpr, exprToString,
    buildCallGraph, buildFlow, buildProgram
  };
});

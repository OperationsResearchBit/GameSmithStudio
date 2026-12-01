/* SPDX-License-Identifier: AGPL-3.0-or-later */
/*
 * GameSmith Studio - SVG renderer (original implementation).
 * Turns a laid-out graph into a self-contained SVG string with inline colours
 * (no CSS variables), so it can be shown on the page and rasterised to PNG.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GameSmithRender = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const LINE_H = 16;
  const FONT = "Arial, Helvetica, sans-serif";
  const THEME = {
    start:    { fill: "#d1fae5", stroke: "#059669" },
    stop:     { fill: "#ffe4e6", stroke: "#e11d48" },
    action:   { fill: "#ccfbf1", stroke: "#0d9488" },
    call:     { fill: "#dbeafe", stroke: "#2563eb" },
    assign:   { fill: "#f1f5f9", stroke: "#64748b" },
    decision: { fill: "#fef3c7", stroke: "#d97706" },
    fn:       { fill: "#dbeafe", stroke: "#2563eb" },
    entry:    { fill: "#d1fae5", stroke: "#059669" },
    dead:     { fill: "#f8fafc", stroke: "#94a3b8" }
  };
  const EDGE = "#475569", RECURSIVE = "#c026d3";

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const f = (n) => Math.round(n * 10) / 10;

  function pathD(pts, back) {
    let d = "M" + f(pts[0].x) + " " + f(pts[0].y);
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      let d1 = { x: 0, y: back ? -1 : 1 }, d2 = { x: 0, y: back ? -1 : 1 };
      if (back) {
        if (i === 0) d1 = { x: 1, y: 0 };
        if (i === n - 2) d2 = { x: -1, y: 0 };
      }
      const k = Math.max(22, Math.min(70, Math.hypot(q.x - p.x, q.y - p.y) / 2));
      d += " C" + f(p.x + d1.x * k) + " " + f(p.y + d1.y * k) + " " +
        f(q.x - d2.x * k) + " " + f(q.y - d2.y * k) + " " + f(q.x) + " " + f(q.y);
    }
    return d;
  }

  function shorten(text, max) {
    return text.length > max ? text.slice(0, max - 1) + "\u2026" : text;
  }

  function nodeShape(n, colors) {
    const x = n.x, y = n.y, w = n.w, h = n.h;
    const st = 'fill="' + colors.fill + '" stroke="' + colors.stroke + '" stroke-width="1.8"' + (n.dashed ? ' stroke-dasharray="6 4"' : "");
    switch (n.kind) {
      case "decision":
        return '<polygon points="' + [x, y - h / 2, x + w / 2, y, x, y + h / 2, x - w / 2, y].map(f).join(" ") + '" ' + st + ' stroke-linejoin="round"/>';
      case "start": case "stop":
        return '<rect x="' + f(x - w / 2) + '" y="' + f(y - h / 2) + '" width="' + w + '" height="' + h + '" rx="' + f(h / 2) + '" ' + st + "/>";
      case "call":
        return '<rect x="' + f(x - w / 2) + '" y="' + f(y - h / 2) + '" width="' + w + '" height="' + h + '" rx="5" ' + st + "/>" +
          '<line x1="' + f(x - w / 2 + 7) + '" y1="' + f(y - h / 2) + '" x2="' + f(x - w / 2 + 7) + '" y2="' + f(y + h / 2) + '" stroke="' + colors.stroke + '" stroke-width="1.4"/>' +
          '<line x1="' + f(x + w / 2 - 7) + '" y1="' + f(y - h / 2) + '" x2="' + f(x + w / 2 - 7) + '" y2="' + f(y + h / 2) + '" stroke="' + colors.stroke + '" stroke-width="1.4"/>';
      case "action":
        return '<polygon points="' + [x - w / 2 + 10, y - h / 2, x + w / 2, y - h / 2, x + w / 2 - 10, y + h / 2, x - w / 2, y + h / 2].map(f).join(" ") + '" ' + st + ' stroke-linejoin="round"/>';
      default:
        return '<rect x="' + f(x - w / 2) + '" y="' + f(y - h / 2) + '" width="' + w + '" height="' + h + '" rx="5" ' + st + "/>";
    }
  }

  /**
   * @param {object} lay   result of GameSmithLayout.layout
   * @param {object} opts  { title?: string, subtitle?: string }
   * @returns {string} SVG markup
   */
  function render(lay, opts) {
    opts = opts || {};
    const W = lay.width, H = lay.height;
    const parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" font-family="' + FONT + '">');
    parts.push('<defs>' +
      '<marker id="gs-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="' + EDGE + '"/></marker>' +
      '<marker id="gs-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="' + RECURSIVE + '"/></marker>' +
      "</defs>");
    parts.push('<rect width="100%" height="100%" fill="#ffffff"/>');
    if (opts.title) {
      parts.push('<text x="16" y="22" font-size="14" font-weight="700" fill="#0f172a">' + esc(opts.title) + "</text>");
    }
    if (opts.subtitle) {
      parts.push('<text x="' + (W - 16) + '" y="22" font-size="11" text-anchor="end" fill="#64748b">' + esc(opts.subtitle) + "</text>");
    }

    const labels = [];
    parts.push('<g fill="none" stroke-linecap="round">');
    lay.edges.forEach((e) => {
      const color = e.recursive ? RECURSIVE : EDGE;
      const marker = e.recursive ? "gs-ar" : "gs-ah";
      const dash = e.conditional ? ' stroke-dasharray="6 5"' : "";
      const dim = e.reachable === false ? ' opacity="0.35"' : "";
      let d, anchor = null;
      if (e.selfLoop) {
        const n = lay.nodes.find((q) => q.id === e.from);
        const rx = n.x + n.w / 2, ry = n.y;
        d = "M" + f(rx) + " " + f(ry - 7) + " C" + f(rx + 40) + " " + f(ry - 26) + " " + f(rx + 40) + " " + f(ry + 26) + " " + f(rx) + " " + f(ry + 7);
        anchor = { x: rx + 30, y: ry - 22, side: 1 };
      } else {
        d = pathD(e.points, !!e.reversed);
        const a = e.points[0], b = e.points[1];
        if (e.label && e.label.length <= 6) {
          const side = b.x < a.x - 1 ? -1 : 1;
          anchor = e.reversed ? { x: a.x + 8, y: a.y - 6, side: 1 } : { x: a.x + side * 8, y: a.y + 17, side };
        } else if (e.label) {
          const t = e.points[e.points.length - 1];
          anchor = { x: t.x + 6, y: t.y - 30, side: 1 };
        }
      }
      parts.push('<path d="' + d + '" stroke="' + color + '" stroke-width="1.7"' + dash + ' marker-end="url(#' + marker + ')"' + dim + "/>");
      if (e.label && anchor) labels.push({ text: e.label, anchor, dim: e.reachable === false });
    });
    parts.push("</g>");

    lay.nodes.forEach((n) => {
      let colors = THEME[n.kind] || THEME.assign;
      if (n.kind === "fn") colors = n.entry ? THEME.entry : n.reachable ? THEME.fn : THEME.dead;
      const dead = n.reachable === false;
      const shape = Object.assign({}, n, { dashed: dead });
      const attrs = n.fnTarget ? ' data-fn="' + esc(n.fnTarget) + '" tabindex="0" role="button" style="cursor:pointer"' : "";
      const lines = n.lines;
      const first = n.y - ((lines.length - 1) * LINE_H) / 2 + 4.5;
      let g = "<g" + attrs + (dead && n.kind !== "fn" ? ' opacity="0.5"' : "") + ">";
      g += "<title>" + esc(n.label) + (dead ? " (not reached)" : "") + "</title>";
      g += nodeShape(shape, colors);
      lines.forEach((ln, i) => {
        g += '<text x="' + f(n.x) + '" y="' + f(first + i * LINE_H) + '" font-size="13" text-anchor="middle" fill="' + (dead ? "#64748b" : "#0f172a") + '">' + esc(ln) + "</text>";
      });
      if (n.kind === "decision" && (n.evaluates === true || n.evaluates === false)) {
        g += '<text x="' + f(n.x - n.w / 2 - 4) + '" y="' + f(n.y - n.h / 2 + 12) + '" font-size="11" font-weight="700" text-anchor="end" fill="#b45309">= ' + n.evaluates + "</text>";
      }
      if (n.kind === "fn" && dead) {
        g += '<text x="' + f(n.x) + '" y="' + f(n.y + n.h / 2 + 13) + '" font-size="10" text-anchor="middle" fill="#64748b">never called</text>';
      }
      g += "</g>";
      parts.push(g);
    });

    labels.forEach((l) => {
      const text = shorten(l.text, 24);
      const w = text.length * 6.2 + 8;
      const x = l.anchor.side < 0 ? l.anchor.x - w : l.anchor.x - 2;
      parts.push('<g' + (l.dim ? ' opacity="0.45"' : "") + '><rect x="' + f(x) + '" y="' + f(l.anchor.y - 11) + '" width="' + f(w) + '" height="15" rx="3" fill="#ffffff" fill-opacity="0.9"/>' +
        '<text x="' + f(x + 4) + '" y="' + f(l.anchor.y) + '" font-size="11" fill="#334155">' + esc(text) + "</text></g>");
    });

    parts.push("</svg>");
    return parts.join("");
  }

  /** Build the call-graph drawing input from a parsed program graph. */
  function callGraphInput(graph) {
    return {
      nodes: graph.nodes.map((n) => Object.assign({}, n, { fnTarget: n.id })),
      edges: graph.edges.map((e) => Object.assign({}, e, {
        label: e.conditional && e.condition ? e.condition : ""
      }))
    };
  }

  return { render, pathD, callGraphInput };
});

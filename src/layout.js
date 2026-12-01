/* SPDX-License-Identifier: AGPL-3.0-or-later */
/*
 * GameSmith Studio - layered graph layout (original implementation).
 *
 * Input : { nodes:[{id,label,kind,...}], edges:[{from,to,label,...}] }
 * Output: nodes with x,y,w,h,lines (centre coordinates), edges with
 *         points[], plus overall width/height.
 *
 * Steps: break cycles (DFS) -> longest-path layering -> dummy nodes for long
 * edges -> barycentre ordering -> coordinate assignment -> edge routing.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GameSmithLayout = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CHAR_W = 7.3, LINE_H = 16, PAD_X = 14, PAD_Y = 9;

  function wrap(text, max) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = "";
    words.forEach((w) => {
      while (w.length > max) {
        if (cur) { lines.push(cur); cur = ""; }
        lines.push(w.slice(0, max)); w = w.slice(max);
      }
      if (!cur) cur = w;
      else if ((cur + " " + w).length <= max) cur += " " + w;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    if (lines.length > 3) {
      lines.length = 3;
      lines[2] = lines[2].slice(0, Math.max(1, max - 1)) + "\u2026";
    }
    return lines.length ? lines : [""];
  }

  function measure(n) {
    const decision = n.kind === "decision";
    const lines = wrap(n.label, decision ? 20 : 30);
    const textW = Math.max.apply(null, lines.map((l) => l.length)) * CHAR_W;
    const textH = lines.length * LINE_H;
    let w, h;
    if (decision) {
      w = Math.max(96, textW * 1.55 + 28);
      h = Math.max(54, textH * 1.9 + 20);
    } else {
      const minW = n.kind === "start" || n.kind === "stop" ? 96 : 76;
      w = Math.max(minW, textW + 2 * PAD_X + (n.kind === "call" ? 10 : n.kind === "action" ? 20 : 0));
      h = Math.max(36, textH + 2 * PAD_Y);
    }
    return { w: Math.round(w), h: Math.round(h), lines };
  }

  function layout(graph, options) {
    const opt = Object.assign({ marginX: 28, marginTop: 28, marginBottom: 28, layerGap: 66, nodeGap: 38 }, options || {});
    const nodes = graph.nodes.map((n) => Object.assign({}, n, measure(n)));
    const byId = {};
    nodes.forEach((n) => { byId[n.id] = n; });

    const edges = [];
    graph.edges.forEach((e, i) => {
      if (!byId[e.from] || !byId[e.to]) return;
      edges.push(Object.assign({}, e, { index: i, selfLoop: e.from === e.to }));
    });
    const real = edges.filter((e) => !e.selfLoop);

    /* 1. cycle breaking */
    const out = {}, incoming = {};
    nodes.forEach((n) => { out[n.id] = []; incoming[n.id] = 0; });
    real.forEach((e) => { out[e.from].push(e); incoming[e.to]++; });
    const mark = {};
    const dfs = (id) => {
      mark[id] = 1;
      out[id].forEach((e) => {
        if (mark[e.to] === 1) e.reversed = true;
        else if (!mark[e.to]) dfs(e.to);
      });
      mark[id] = 2;
    };
    nodes.filter((n) => incoming[n.id] === 0).forEach((n) => { if (!mark[n.id]) dfs(n.id); });
    nodes.forEach((n) => { if (!mark[n.id]) dfs(n.id); });

    /* 2. longest-path layering on the acyclic edge set */
    const fwd = real.filter((e) => !e.reversed);
    const indeg = {}, layerOf = {}, succ = {};
    nodes.forEach((n) => { indeg[n.id] = 0; layerOf[n.id] = 0; succ[n.id] = []; });
    fwd.forEach((e) => { indeg[e.to]++; succ[e.from].push(e.to); });
    const queue = nodes.filter((n) => indeg[n.id] === 0).map((n) => n.id);
    while (queue.length) {
      const id = queue.shift();
      succ[id].forEach((t) => {
        layerOf[t] = Math.max(layerOf[t], layerOf[id] + 1);
        if (--indeg[t] === 0) queue.push(t);
      });
    }

    /* 3. layer arrays and dummy nodes for edges that span several layers */
    const items = {};
    const nbUp = {}, nbDown = {};
    const ids = [];
    const addItem = (it) => { items[it.id] = it; nbUp[it.id] = []; nbDown[it.id] = []; ids.push(it.id); };
    nodes.forEach((n) => addItem({ id: n.id, w: n.w, h: n.h, layer: layerOf[n.id], dummy: false, back: false }));
    real.forEach((e) => {
      const a = e.reversed ? e.to : e.from;
      const b = e.reversed ? e.from : e.to;
      const chain = [a];
      for (let l = layerOf[a] + 1; l < layerOf[b]; l++) {
        const id = "~" + e.index + "_" + l;
        addItem({ id, w: 8, h: 0, layer: l, dummy: true, back: !!e.reversed });
        chain.push(id);
      }
      chain.push(b);
      e.chain = chain;
      for (let i = 0; i < chain.length - 1; i++) {
        nbDown[chain[i]].push(chain[i + 1]);
        nbUp[chain[i + 1]].push(chain[i]);
      }
    });
    const depth = Math.max.apply(null, ids.map((id) => items[id].layer)) + 1;
    const layers = [];
    for (let l = 0; l < depth; l++) layers.push([]);
    ids.forEach((id) => layers[items[id].layer].push(id));

    /* 4. ordering by barycentre; back-edge dummies are kept on the right */
    const posIn = () => {
      const pos = {};
      layers.forEach((arr) => arr.forEach((id, i) => { pos[id] = i; }));
      return pos;
    };
    const sweep = (l, nbMap) => {
      const pos = posIn();
      const keyed = layers[l].map((id, i) => {
        const nb = nbMap[id];
        const bary = nb.length ? nb.reduce((s, x) => s + pos[x], 0) / nb.length : i;
        return { id, bary, i, back: items[id].back ? 1 : 0 };
      });
      keyed.sort((p, q) => p.back - q.back || p.bary - q.bary || p.i - q.i);
      layers[l] = keyed.map((k) => k.id);
    };
    for (let it = 0; it < 12; it++) {
      if (it % 2 === 0) for (let l = 1; l < depth; l++) sweep(l, nbUp);
      else for (let l = depth - 2; l >= 0; l--) sweep(l, nbDown);
    }

    /* 5. x coordinates */
    const sep = (a, b) => (items[a].w + items[b].w) / 2 + (items[a].dummy || items[b].dummy ? 16 : opt.nodeGap);
    layers.forEach((arr) => {
      let x = 0;
      arr.forEach((id, i) => {
        if (i > 0) x += sep(arr[i - 1], id);
        items[id].x = x;
      });
      const mid = arr.length ? (items[arr[0]].x + items[arr[arr.length - 1]].x) / 2 : 0;
      arr.forEach((id) => { items[id].x -= mid; });
    });
    const settle = (arr, desired) => {
      const n = arr.length;
      const F = new Array(n), B = new Array(n);
      for (let i = 0; i < n; i++) {
        F[i] = i === 0 ? desired[i] : Math.max(desired[i], F[i - 1] + sep(arr[i - 1], arr[i]));
      }
      for (let i = n - 1; i >= 0; i--) {
        B[i] = i === n - 1 ? desired[i] : Math.min(desired[i], B[i + 1] - sep(arr[i], arr[i + 1]));
      }
      arr.forEach((id, i) => { items[id].x = (F[i] + B[i]) / 2; });
    };
    for (let pass = 0; pass < 10; pass++) {
      const mode = pass % 3; // 0 = up neighbours, 1 = down neighbours, 2 = both
      const order = mode === 1 ? layers.map((_, i) => depth - 1 - i) : layers.map((_, i) => i);
      order.forEach((l) => {
        const arr = layers[l];
        const desired = arr.map((id) => {
          const nb = mode === 0 ? nbUp[id] : mode === 1 ? nbDown[id] : nbUp[id].concat(nbDown[id]);
          return nb.length ? nb.reduce((s, x) => s + items[x].x, 0) / nb.length : items[id].x;
        });
        settle(arr, desired);
      });
    }

    /* 6. y coordinates */
    let y = opt.marginTop;
    layers.forEach((arr) => {
      const h = Math.max(0, Math.max.apply(null, arr.map((id) => items[id].h)));
      arr.forEach((id) => { items[id].y = y + h / 2; });
      y += h + opt.layerGap;
    });
    const bottom = y - opt.layerGap + opt.marginBottom;

    /* 7. normalise x */
    let minX = Infinity, maxX = -Infinity;
    ids.forEach((id) => {
      minX = Math.min(minX, items[id].x - items[id].w / 2);
      maxX = Math.max(maxX, items[id].x + items[id].w / 2);
    });
    const hasBack = edges.some((e) => e.reversed || e.selfLoop);
    const shift = opt.marginX - minX;
    ids.forEach((id) => { items[id].x += shift; });
    const width = Math.round(maxX - minX + 2 * opt.marginX + (hasBack ? 56 : 0));

    nodes.forEach((n) => { n.x = items[n.id].x; n.y = items[n.id].y; });

    /* 8. edge routing */
    edges.forEach((e) => {
      if (e.selfLoop) return;
      const chain = e.chain.map((id) => items[id]);
      const first = chain[0], last = chain[chain.length - 1];
      const mid = chain.slice(1, -1).map((c) => ({ x: c.x, y: c.y }));
      if (!e.reversed) {
        e.points = [{ x: first.x, y: first.y + first.h / 2 }].concat(mid, [{ x: last.x, y: last.y - last.h / 2 }]);
      } else {
        // path runs from the lower node (original source) up to the upper node (original target)
        e.points = [{ x: last.x + last.w / 2, y: last.y }].concat(mid.reverse(), [{ x: first.x + first.w / 2, y: first.y }]);
      }
    });

    return { nodes, edges, width, height: Math.round(bottom), options: opt };
  }

  return { layout, measure, wrap };
});

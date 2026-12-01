/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* Action icons drawn before function names in the diagrams. Inline vectors only, so PNG/JPG/SVG export keeps them. */
(function (root, factory) {
  var m = factory();
  if (typeof module === "object" && module.exports) module.exports = m; else root.GameSmithIcons = m;
})(this, function () {
  var ICONS = {
    heal: '<circle cx="12" cy="12" r="11" fill="#fff"/><path d="M10 5h4v5h5v4h-5v5h-4v-5H5v-4h5z" fill="#d32f2f"/>',
    attack: '<path d="M4 20l3-1 11-11 1-4-4 1L4 16z" fill="#fff" stroke="#333" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 21l3-3" stroke="#8d6e63" stroke-width="2.5"/>',
    defend: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#1976d2" stroke="#fff" stroke-width="1.5"/>',
    spawn: '<circle cx="12" cy="12" r="11" fill="#388e3c"/><path d="M11 6h2v5h5v2h-5v5h-2v-5H6v-2h5z" fill="#fff"/>',
    win: '<path d="M12 2l3 7 7 .6-5.3 4.8 1.6 7.1L12 17.8 5.7 21.5l1.6-7.1L2 9.6 9 9z" fill="#fbc02d" stroke="#333" stroke-width="1"/>',
    lose: '<circle cx="12" cy="12" r="11" fill="#424242"/><path d="M7 7l10 10M17 7L7 17" stroke="#fff" stroke-width="2.5"/>',
    turn: '<circle cx="12" cy="12" r="11" fill="#7b1fa2"/><path d="M7 12h9m-4-4l4 4-4 4" stroke="#fff" stroke-width="2.5" fill="none"/>',
    beam: '<rect x="2" y="9" width="20" height="6" rx="3" fill="#fff" stroke="#333" stroke-width="1"/>'
  };
  var KEYS = {
    heal: ["heal", "cure", "medic", "potion", "restore", "revive"],
    attack: ["attack", "hit", "strike", "slash", "stab", "damage"],
    defend: ["defend", "block", "shield", "guard", "protect"],
    spawn: ["spawn", "summon", "create", "add"],
    win: ["win", "victory", "score", "reward"],
    lose: ["lose", "die", "death", "dead", "gameover"],
    turn: ["turn", "next", "advance", "switch"],
    beam: ["beam", "laser", "zap", "magic", "cast"]
  };
  var custom = {}, enabled = true;
  function clean(s) {
    s = String(s || "").slice(0, 4000);
    s = s.replace(/<(?!\/?(?:path|circle|rect|line|polyline|polygon|ellipse|g)\b)[^>]*>/gi, "");
    s = s.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/javascript:/gi, "").replace(/\s(?:href|xlink:href|style)\s*=\s*("[^"]*"|'[^']*')/gi, "");
    return s;
  }
  function setCustom(map) { for (var k in map) custom[String(k).toLowerCase()] = clean(map[k]); }
  function setEnabled(v) { enabled = !!v; }
  function pick(label) {
    var words = String(label).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (custom[w]) return custom[w];
      for (var n in KEYS) if (KEYS[n].indexOf(w) >= 0) return ICONS[n];
    }
    return null;
  }
  function apply(svg) {
    if (!enabled) return svg;
    return svg.replace(/<text\b([^>]*)>([^<]*)<\/text>/g, function (all, attrs, content) {
      if (/data-icon/.test(attrs)) return all;
      var icon = pick(content); if (!icon) return all;
      var mx = /\sx="(-?[\d.]+)"/.exec(attrs), my = /\sy="(-?[\d.]+)"/.exec(attrs);
      if (!mx || !my) return all;
      var x = parseFloat(mx[1]), y = parseFloat(my[1]);
      var fm = /font-size="([\d.]+)/.exec(attrs), fs = fm ? parseFloat(fm[1]) : 12;
      var size = fs * 1.15, gap = 3, w = content.length * fs * 0.6;
      var anchor = (/text-anchor="(\w+)"/.exec(attrs) || [0, "start"])[1];
      var left = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
      var shift = anchor === "middle" ? (size + gap) / 2 : anchor === "end" ? 0 : size + gap;
      var ix = left - (anchor === "start" ? 0 : 0) - (anchor === "start" ? 0 : size + gap) + (anchor === "start" ? 0 : (anchor === "middle" ? (size + gap) : 0));
      if (anchor === "start") ix = x; else if (anchor === "middle") ix = x - w / 2 - (size + gap) / 2; else ix = x - w - size - gap;
      var g = '<g data-icon="1" transform="translate(' + ix.toFixed(1) + " " + (y - size * 0.85).toFixed(1) + ") scale(" + (size / 24).toFixed(3) + ')">' + icon + "</g>";
      var a2 = attrs.replace(/\sx="[^"]*"/, ' x="' + (x + shift).toFixed(1) + '"') + ' data-icon="1"';
      return g + "<text" + a2 + ">" + content + "</text>";
    });
  }
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    var cfg = (window.GAMESMITH_CONFIG && window.GAMESMITH_CONFIG.icons) || {};
    var qs = new URLSearchParams(location.search), q = qs.get("icons");
    if (cfg.enabled === false || q === "off") enabled = false;
    var src = (q && q !== "off") ? q : cfg.source;
    if (enabled && src) {
      try {
        var url = new URL(src);
        if (url.protocol === "https:" && ["operationsresearchbit.github.io", "raw.githubusercontent.com"].indexOf(url.hostname) >= 0) {
          fetch(url.href, { credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (m) {
            setCustom(m);
            var ta = document.querySelector("textarea"); if (ta) ta.dispatchEvent(new Event("input", { bubbles: true }));
          }).catch(function () {});
        }
      } catch (e) {}
    }
  }
  return { ICONS: ICONS, KEYS: KEYS, apply: apply, setCustom: setCustom, setEnabled: setEnabled, pick: pick };
});
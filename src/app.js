/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* GameSmith Studio - page controller. */
(function () {
  "use strict";

  const P = window.GameSmithParser, L = window.GameSmithLayout, R = window.GameSmithRender;
  const EX = window.GameSmithExamples, AI = window.GameSmithAI;
  const CONFIG = window.GAMESMITH_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const PCFG = CONFIG.premium || {};
  const storage = (() => { try { window.localStorage.getItem("x"); return window.localStorage; } catch (e) { const m = {}; return { getItem: (k) => m[k] || null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; } })();
  const premium = window.GameSmithPremium.create({ config: PCFG, storage, fetch: window.fetch.bind(window) });

  const MAX_SIDE = 12000;        // browsers cap canvas width/height
  const MAX_PIXELS = 60e6;       // and total area

  const state = { program: null, graph: null, view: "graph", fn: null, overrides: {}, svg: "", w: 0, h: 0, name: "call-graph" };

  /* ----------------------------- helpers ----------------------------- */
  function setError(err) {
    const box = $("error");
    if (!err) { box.hidden = true; box.textContent = ""; box.dataset.line = ""; return; }
    box.hidden = false;
    box.textContent = err.message + (err.line ? "  (click to jump to the line)" : "");
    box.dataset.line = err.line || "";
  }

  function jumpToLine(n) {
    const ta = $("code");
    const lines = ta.value.split("\n");
    let start = 0;
    for (let i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(start, start + (lines[n - 1] || "").length);
  }

  function download(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ----------------------------- rendering --------------------------- */
  function show(svg, w, h) {
    svg = window.GameSmithIcons ? window.GameSmithIcons.apply(svg) : svg; state.svg = svg; state.w = w; state.h = h;
    $("stage").innerHTML = svg;
  }

  function showGraph() {
    state.view = "graph"; state.fn = null; state.name = "call-graph";
    const lay = L.layout(R.callGraphInput(state.graph));
    show(R.render(lay, { title: "Call graph", subtitle: "click a function to see its flow chart" }), lay.width, lay.height);
    $("viewTitle").textContent = "Call graph";
    $("back").hidden = true;
    $("vars").hidden = true;
    renderLegend();
  }

  function showFlow(fn) {
    state.view = "flow"; state.fn = fn; state.name = "flow-" + fn;
    const flow = P.buildFlow(state.program, fn, state.overrides);
    const lay = L.layout(flow);
    show(R.render(lay, { title: fn + "()", subtitle: "flow chart" }), lay.width, lay.height);
    $("viewTitle").textContent = fn + "() flow chart";
    $("back").hidden = false;
    renderVars(flow.variables);
    renderLegend();
  }

  function renderVars(vars) {
    const names = Object.keys(vars);
    $("vars").hidden = names.length === 0;
    const grid = $("varGrid");
    grid.innerHTML = "";
    names.forEach((name) => {
      const label = document.createElement("label");
      label.textContent = name;
      const input = document.createElement("input");
      input.type = "text";
      input.dataset.var = name;
      input.value = state.overrides[name] !== undefined ? String(state.overrides[name]) : "";
      input.placeholder = vars[name] === null ? "unknown" : String(vars[name]);
      input.setAttribute("aria-label", "Starting value of " + name);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") reevaluate(); });
      label.appendChild(input);
      grid.appendChild(label);
    });
    $("varStatus").textContent = "";
  }

  function reevaluate() {
    const next = {};
    let bad = null;
    document.querySelectorAll("#varGrid input").forEach((inp) => {
      const v = inp.value.trim();
      if (v === "") return;
      if (/^-?\d+$/.test(v)) next[inp.dataset.var] = parseInt(v, 10);
      else if (v === "true") next[inp.dataset.var] = true;
      else if (v === "false") next[inp.dataset.var] = false;
      else bad = inp.dataset.var;
    });
    if (bad) { $("varStatus").textContent = "'" + bad + "' must be a whole number, true or false."; return; }
    state.overrides = next;
    showFlow(state.fn);
  }

  function renderLegend() {
    const chip = (c, f, t) => '<span><span class="chip" style="border-color:' + c + ";background:" + f + '"></span>' + t + "</span>";
    $("legend").innerHTML = state.view === "graph"
      ? chip("#059669", "#d1fae5", "main()") + chip("#2563eb", "#dbeafe", "function") + chip("#94a3b8", "#f8fafc", "never called") +
        '<span><i style="border-top-style:dashed"></i>conditional call</span><span><i style="border-color:#c026d3"></i>recursive call</span>'
      : chip("#0d9488", "#ccfbf1", "do ACTION") + chip("#2563eb", "#dbeafe", "call function") + chip("#64748b", "#f1f5f9", "variable change") +
        chip("#d97706", "#fef3c7", "decision / loop") + "<span>faded = branch not reached with these values</span>";
  }

  /* ----------------------------- generate ---------------------------- */
  function generate() {
    try {
      const built = P.buildProgram($("code").value);
      state.program = built.program; state.graph = built.graph; state.overrides = {};
      setError(null);
      showGraph();
      return true;
    } catch (err) {
      if (err instanceof P.GameSmithError) { setError(err); return false; }
      throw err;
    }
  }

  /* ----------------------------- export ------------------------------ */
  function rasterise(svg, w, h, scale, watermark) {
    let s = scale;
    s = Math.min(s, MAX_SIDE / Math.max(w, h), Math.sqrt(MAX_PIXELS / (w * h)));
    const cw = Math.max(1, Math.floor(w * s)), ch = Math.max(1, Math.floor(h * s));
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = cw; canvas.height = ch;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        if (watermark) {
          ctx.font = Math.max(11, Math.round(11 * (cw / w))) + "px Arial, Helvetica, sans-serif";
          ctx.textAlign = "right";
          ctx.fillStyle = "rgba(100,116,139,0.85)";
          ctx.fillText("Made with GameSmith Studio", cw - 10 * (cw / w), ch - 8 * (cw / w));
        }
        canvas.toBlob((b) => (b ? resolve({ blob: b, w: cw, h: ch }) : reject(new Error("Could not create the PNG (image too large?)"))), "image/png");
      };
      img.onerror = () => reject(new Error("Could not draw the diagram to an image"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }

  function toJpg(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext("2d");
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the JPG"))), "image/jpeg", 0.92);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not create the JPG")); };
    img.src = url;
  });
}

async function downloadPng() {
    const btn = $("dlPng");
    btn.disabled = true;
    $("exportStatus").textContent = "Rendering...";
    try {
      const locked = !premium.isPremium();
      const scale = locked ? 1 : parseInt($("scale").value, 10);
      let fmt = $("format").value; let note = "";
    if (fmt === "png" && locked) { fmt = "jpg"; note = " (PNG is premium, so it was saved as JPG.)"; }
    const out = await rasterise(state.svg, state.w, state.h, scale, locked);
    const fileBlob = fmt === "jpg" ? await toJpg(out.blob) : out.blob;
      download(fileBlob, "gamesmith-" + state.name + "-" + scale + "x." + fmt);
      $("exportStatus").textContent = "Saved " + out.w + " x " + out.h + " px " + fmt.toUpperCase() + "." + note;
    } catch (err) {
      $("exportStatus").textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  function downloadSvg() {
    if (!premium.isPremium()) {
      $("premium").hidden = false;
      $("premStatus").textContent = "SVG download is a premium feature.";
      $("premium").scrollIntoView({ block: "nearest" });
      return;
    }
    download(new Blob([state.svg], { type: "image/svg+xml" }), "gamesmith-" + state.name + ".svg");
  }

  /* ------------------------------ AI panel --------------------------- */
  async function aiGenerate() {
    const prompt = $("aiPrompt").value.trim();
    const status = $("aiStatus");
    if (!prompt) { status.textContent = "Describe a game first."; return; }
    $("aiGo").disabled = true;
    status.textContent = "Asking Claude...";
    try {
      const text = await AI.generate(prompt, {
        apiKey: $("aiKey").value.trim(),
        proxyUrl: CONFIG.proxyUrl || "",
        validate: (t) => P.buildProgram(t)
      });
      $("code").value = text;
      $("examples").value = "";
      generate();
      status.textContent = "Done. Click a function in the diagram to see its flow.";
    } catch (err) {
      status.textContent = "Failed: " + err.message;
    } finally {
      $("aiGo").disabled = false;
    }
  }

  /* ------------------------------ premium UI ------------------------- */
  function applyPremiumUi() {
    const on = premium.isPremium();
    const sel = $("scale");
    Array.prototype.forEach.call(sel.options, (o) => {
      const v = parseInt(o.value, 10);
      o.disabled = !on && v > 1;
      o.textContent = v + "x" + (!on && v > 1 ? " (premium)" : "");
    });
    sel.value = on ? "3" : "1";
    $("dlPng").textContent = on ? "Download HD image" : "Download image (free, 1x)";
    $("dlSvg").textContent = on ? "SVG" : "SVG (premium)";
    $("premium").hidden = on || !premium.enabled();
    if (PCFG.checkoutUrl) $("buy").href = PCFG.checkoutUrl; else $("buy").classList.add("off");
  }

  async function activatePremium(input) {
    $("premStatus").textContent = "Checking...";
    try {
      await premium.activate(input);
      applyPremiumUi();
      $("exportStatus").textContent = "Premium unlocked. Thank you!";
    } catch (err) {
      $("premStatus").textContent = err.message;
    }
  }

  /* ------------------------------- wiring ---------------------------- */
  function init() {
    const sel = $("examples");
    Object.keys(EX).forEach((name) => {
      const o = document.createElement("option");
      o.value = name; o.textContent = name;
      sel.appendChild(o);
    });
    sel.addEventListener("change", () => {
      if (EX[sel.value]) { $("code").value = EX[sel.value]; generate(); }
    });

    $("generate").addEventListener("click", generate);
    $("code").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); generate(); }
      if (e.key === "Tab" && !e.shiftKey) {
        e.preventDefault();
        const ta = e.target, s = ta.selectionStart;
        ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(ta.selectionEnd);
        ta.selectionStart = ta.selectionEnd = s + 2;
      }
    });
    $("error").addEventListener("click", () => { const n = parseInt($("error").dataset.line, 10); if (n) jumpToLine(n); });

    $("stage").addEventListener("click", (e) => {
      const t = e.target.closest("[data-fn]");
      if (t && state.view === "graph") showFlow(t.getAttribute("data-fn"));
    });
    $("stage").addEventListener("keydown", (e) => {
      const t = e.target.closest && e.target.closest("[data-fn]");
      if (t && (e.key === "Enter" || e.key === " ") && state.view === "graph") { e.preventDefault(); showFlow(t.getAttribute("data-fn")); }
    });
    $("back").addEventListener("click", showGraph);
    $("reeval").addEventListener("click", reevaluate);
    $("zoom").addEventListener("change", () => { $("stage").classList.toggle("actual", $("zoom").value === "actual"); });
    $("dlPng").addEventListener("click", downloadPng);
    $("dlSvg").addEventListener("click", downloadSvg);

    $("aiGo").addEventListener("click", aiGenerate);
    document.querySelectorAll("[data-prompt]").forEach((b) => b.addEventListener("click", () => { $("aiPrompt").value = b.dataset.prompt; }));
    if (CONFIG.proxyUrl) $("keyRow").hidden = true;

    $("activate").addEventListener("click", () => {
      const key = $("licenseKey").value.trim();
      if (key) activatePremium({ key });
    });
    applyPremiumUi();
    const sid = new URLSearchParams(window.location.search).get("session_id");
    if (sid && premium.enabled()) {
      activatePremium({ session_id: sid });
      window.history.replaceState(null, "", window.location.pathname);
    } else {
      premium.recheck().then(applyPremiumUi);
    }

    const first = Object.keys(EX)[0];
    sel.value = first;
    $("code").value = EX[first];
    generate();
  }

  init();
})();

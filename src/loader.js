/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* Loads a program from ?src=<https url> on an allow-listed host. The text is only parsed, never executed. */
(function () {
  var ALLOW = ["operationsresearchbit.github.io", "raw.githubusercontent.com"];
  var MAX = 200000;
  var q = new URLSearchParams(location.search).get("src");
  if (!q) return;
  var status = document.getElementById("exportStatus");
  function say(m) { if (status) status.textContent = m; }
  var url;
  try { url = new URL(q); } catch (e) { return say("Invalid src link."); }
  if (url.protocol !== "https:" || ALLOW.indexOf(url.hostname) < 0) return say("src host not allowed: " + url.hostname);
  fetch(url.href, { credentials: "omit", referrerPolicy: "no-referrer" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
    .then(function (txt) {
      if (txt.length > MAX) throw new Error("file too large");
      var ta = document.querySelector("textarea");
      if (!ta) throw new Error("editor not found");
      ta.value = txt;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.dispatchEvent(new Event("change", { bubbles: true }));
      var b = Array.prototype.find.call(document.querySelectorAll("button"), function (x) { return /draw|render|run|visuali|generate/i.test(x.textContent); });
      if (b) b.click();
      say("Loaded " + url.pathname.split("/").pop());
    })
    .catch(function (e) { say("Could not load src: " + e.message); });
})();
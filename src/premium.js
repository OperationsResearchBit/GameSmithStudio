/* SPDX-License-Identifier: AGPL-3.0-or-later */
/*
 * GameSmith Studio - premium gate (client side).
 *
 * IMPORTANT: this runs in the visitor's browser and the source is public, so
 * it is a convenience lock, not security. Payment is verified server-side by
 * worker/verify.js; see docs/PREMIUM.md.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GameSmithPremium = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KEY = "gamesmith.premium";

  /**
   * @param {{config?:{enabled?:boolean,verifyUrl?:string}, storage?:{getItem,setItem,removeItem}, fetch?:Function}} opts
   */
  function create(opts) {
    opts = opts || {};
    const cfg = opts.config || {};
    const storage = opts.storage;
    const doFetch = opts.fetch;

    const read = () => {
      try { return JSON.parse(storage.getItem(KEY) || "null"); } catch (e) { return null; }
    };
    const post = async (body) => {
      if (!cfg.verifyUrl) throw new Error("Premium is not configured yet.");
      const res = await doFetch(cfg.verifyUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      return { res, data };
    };

    return {
      enabled: () => !!cfg.enabled,
      /** When premium is not enabled in config.js, everything is unlocked. */
      isPremium() {
        if (!cfg.enabled) return true;
        const v = read();
        return !!(v && v.token);
      },
      /** @param {{session_id?:string,key?:string}} input */
      async activate(input) {
        const { res, data } = await post(input);
        if (!res.ok || !data.token) throw new Error(data.error || "Could not verify that purchase.");
        try { storage.setItem(KEY, JSON.stringify({ token: data.token })); } catch (e) { /* private mode */ }
        return true;
      },
      /** Re-validate a stored token; only an explicit "invalid" answer removes it. */
      async recheck() {
        const v = read();
        if (!v || !v.token) return;
        try {
          const { res, data } = await post({ token: v.token });
          if (res.ok && data.valid === false) this.clear();
        } catch (e) { /* offline: keep what we have */ }
      },
      clear() { try { storage.removeItem(KEY); } catch (e) { /* ignore */ } }
    };
  }

  return { create, KEY };
});

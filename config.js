/* SPDX-License-Identifier: AGPL-3.0-or-later */
/*
 * Site configuration. This file is public: never put an API key or secret here.
 */
window.GAMESMITH_CONFIG = {
  // Optional server-side proxy for the AI demo (docs/AI_INTEGRATION.md).
  // Leave empty to make visitors paste their own Anthropic API key.
  proxyUrl: "",

  // Premium HD export (docs/PREMIUM.md). While enabled is false everything is free.
  icons: { enabled: true, source: "https://raw.githubusercontent.com/OperationsResearchBit/LoopLabs/main/icons/manifest.json" },
  premium: {
    enabled: true,
    checkoutUrl: "", // Stripe Payment Link whose success URL ends in ?session_id={CHECKOUT_SESSION_ID}
    verifyUrl: ""    // URL of worker/verify.js
  }
};

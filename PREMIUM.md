# Premium HD export

Free visitors get a **1x PNG with a small watermark**. Premium visitors get **2x-4x PNG, no watermark, and SVG**. While `premium.enabled` is `false` in `config.js` (the default), everything is free and none of this UI appears.

## Be realistic about the lock

The site is static and the source is public AGPL code, so the check in the browser can be edited out by anyone. It stops casual users, not determined ones. The real value you are selling is convenience, polish and support.

## Why GitHub repo secrets don't help here

Repo secrets only exist inside GitHub Actions. A Pages site is plain files in the visitor's browser, so a secret placed in it would be public. The Stripe secret key must live in a small server function instead: `worker/verify.js` (Cloudflare Worker, free tier) is included. A Firebase Cloud Function can do the same job; it needs the same three behaviours (see the header of `worker/verify.js`). Cloud Functions generally require Firebase's pay-as-you-go plan to call Stripe.

## Setup without webhooks

1. In Stripe, create a **Payment Link** for your product. Under *After payment*, redirect to
   `https://operationsresearchbit.github.io/GameSmithStudio/?session_id={CHECKOUT_SESSION_ID}`.
2. Deploy `worker/verify.js` to Cloudflare Workers with:
   - secrets `STRIPE_SECRET_KEY` and `TOKEN_SECRET` (any long random string)
   - variable `ALLOWED_ORIGIN` = `https://operationsresearchbit.github.io`
   - optional KV namespace `LICENSES` for keys you issue by hand (key -> `1`)
3. In `config.js` set `premium.enabled: true`, `checkoutUrl` (the Payment Link) and `verifyUrl` (the Worker URL).
4. Test in Stripe **test mode** first, then switch to live keys.

Flow: buyer pays, Stripe redirects back with `session_id`, the page sends it to your Worker, the Worker asks Stripe whether that session is paid, and returns a signed token (valid 365 days) that the page stores in `localStorage`. On later visits the page re-checks the token and keeps it if the Worker is unreachable.

## What this does not handle (until you add webhooks)

Refunds, chargebacks and cancellations don't revoke access automatically. Handle those by hand, or rotate `TOKEN_SECRET` to invalidate every token at once. Anyone with a paid `session_id` URL could reuse it; for a small tool that is usually acceptable.

## Later: webhooks

Add a Stripe webhook endpoint that writes paid/refunded customers to a store (Firebase or Worker KV), and make `verify.js` consult it instead of trusting the session alone.

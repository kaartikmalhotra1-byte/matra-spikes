# Matra

Matra checks translated app screens in Hindi, Tamil and Bengali for rendering and translation defects, and bills per screen check through Stripe. Built in one day at the Make it Count buildathon (Stripe x The Product Folks, 12 December 2026). The full spec is `BUILD_SPEC.md`; read it before writing code, and follow its build order.

## Stack

Next.js (App Router, TypeScript) on Vercel · Tailwind with CSS variables from the Figma Variables · Motion (framer-motion) · Neon Postgres with Drizzle · Vercel Blob · sharp · a vision model behind one adapter (Anthropic, or Google Gemini via @google/genai, chosen by env var) · stripe-node.

## Rules that are not negotiable

These come from tested Stripe spikes on this exact account and from the product's trust promises. Do not work around them.

1. **Stripe is test mode only.** Keys come from environment variables; never commit, log or print them.
2. **This is an India-registered Stripe account with INR as its default currency.** Every price, credit grant and Checkout Session uses `currency: "usd"` explicitly. Setup-mode Checkout fails without it.
3. **Never call `invoices.create()` to bill a subscription.** It produces an empty $0 invoice for metered subscriptions. To bill now: `subscriptions.update(id, { billing_cycle_anchor: "now", proration_behavior: "none" })`, then `invoices.pay(invoiceId)` if the new invoice is not already paid.
4. **No billing thresholds on subscriptions.** Stripe's threshold job took about 10 minutes and left the invoice in draft. The demo closes the period on demand instead.
5. **Meter usage takes 60 to 90 seconds to register in Stripe.** Never read usage back from Stripe in a user-facing flow and expect it to be current. Live numbers come from Matra's own ledger.
6. **Never show "the newest invoice" as the current bill.** List invoices, hide those with a $0 total, sort newest first.
7. **Any invoice or subscription gets a description** ("Matra screen checks: export of services"). Indian export rules block finalizing an invoice without one.
8. **One meter event per run, not per check**, with identifier `run_{runId}` and value = billable checks in that run. Stripe allows only one concurrent meter event call per customer per meter, and checks run in parallel.
9. **Never bill beyond the approved cap.** The server checks the ledger before every check; at the cap the run pauses.
10. **No evidence, no charge.** A check is billable only once its report is saved, and no finding is saved without its rule or evidence crop.
11. **The ledger is append-only.** Insert entries; never update or delete them. Balances are sums.
12. **Never truncate Indic text in Matra's own UI.** Let it wrap. Every Indic string carries a `lang` attribute (`hi`, `ta`, `bn`) so CSS can give it a 1.75 line height.

## Commands

- `npm run dev`: local dev server
- `npm run db:push`: push the Drizzle schema to Neon
- `npm run stripe:setup`: create or find the meter, product, price and portal configuration (idempotent)
- `stripe listen --forward-to localhost:3000/api/stripe/webhook`: local webhooks (the deployed Vercel URL is the real endpoint)

## Running scripts inside a Claude Code cloud session

The Stripe Node SDK ignores the session proxy. In scripts run there, create the client with `httpClient: Stripe.createFetchHttpClient()` and run with `NODE_USE_ENV_PROXY=1`. This does not apply on Vercel.

## Working style

- Follow the build order and its time gates in `BUILD_SPEC.md`. The Stripe loop and the check pipeline come before any polish.
- Deploy early and often; the judges use the live Vercel URL.
- When a Figma frame link is given, read it through the Figma MCP and match it. Figma Variables are the source of truth for tokens.

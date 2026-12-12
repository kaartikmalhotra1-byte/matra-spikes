import Stripe from "stripe";

// Claude Code cloud sessions proxy outbound HTTPS and swap in the real key
// for api.stripe.com even when the client is given a dummy one — see
// spec/CLAUDE.md. createFetchHttpClient + NODE_USE_ENV_PROXY=1 is required
// for that proxy to work; neither applies on Vercel, where a real
// STRIPE_SECRET_KEY must be set.
export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_dummy", {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2025-09-30.clover" as Stripe.LatestApiVersion,
});

export const STRIPE_PRICE_ID = process.env.STRIPE_PRICE_ID ?? "";
export const STRIPE_METER_EVENT_NAME = process.env.STRIPE_METER_EVENT_NAME ?? "screen_checks";

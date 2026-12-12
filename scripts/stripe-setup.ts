// Idempotent Stripe setup: meter + product + graduated metered price.
// Run with: NODE_USE_ENV_PROXY=1 npx tsx scripts/stripe-setup.ts
// Prints STRIPE_PRICE_ID and STRIPE_METER_EVENT_NAME to set as env vars.
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "sk_test_dummy", {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2025-09-30.clover" as Stripe.LatestApiVersion,
});

const METER_EVENT_NAME = "screen_checks";
const PRODUCT_NAME = "Matra screen check";

async function main() {
  let meter = (await stripe.billing.meters.list({ limit: 100 })).data.find(
    (m) => m.event_name === METER_EVENT_NAME && m.status === "active"
  );
  if (!meter) {
    meter = await stripe.billing.meters.create({
      display_name: "Screen checks",
      event_name: METER_EVENT_NAME,
      default_aggregation: { formula: "sum" },
      customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
      value_settings: { event_payload_key: "value" },
    });
    console.log("Created meter", meter.id);
  } else {
    console.log("Reusing meter", meter.id);
  }

  const products = await stripe.products.list({ limit: 100 });
  let product = products.data.find((p) => p.name === PRODUCT_NAME && p.active);
  if (!product) {
    product = await stripe.products.create({
      name: PRODUCT_NAME,
      description: "AI localisation QA checks on Indic app screens, billed per check.",
    });
    console.log("Created product", product.id);
  } else {
    console.log("Reusing product", product.id);
  }

  const prices = await stripe.prices.list({ product: product.id, limit: 100 });
  let price = prices.data.find(
    (p) =>
      p.active &&
      p.recurring?.meter === meter!.id &&
      p.billing_scheme === "tiered" &&
      p.tiers_mode === "graduated"
  );
  if (!price) {
    price = await stripe.prices.create({
      currency: "usd",
      product: product.id,
      billing_scheme: "tiered",
      tiers_mode: "graduated",
      tiers: [
        { up_to: 500, unit_amount: 20 },
        { up_to: 5000, unit_amount: 12 },
        { up_to: "inf", unit_amount: 8 },
      ],
      recurring: {
        interval: "month",
        interval_count: 1,
        usage_type: "metered",
        meter: meter.id,
      },
    });
    console.log("Created price", price.id);
  } else {
    console.log("Reusing price", price.id);
  }

  console.log("\n--- Set these env vars ---");
  console.log(`STRIPE_PRICE_ID=${price.id}`);
  console.log(`STRIPE_METER_EVENT_NAME=${meter.event_name}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import Stripe from "stripe";

// ---------------------------------------------------------------------------
// Key handling: never write this to a file, log it, or let it leak into
// console output. We only check its shape before constructing the client.
// ---------------------------------------------------------------------------
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;
if (!STRIPE_KEY) {
  console.error(
    "STRIPE_SECRET_KEY is not set. Export a test-mode Stripe secret key (sk_test_...) and re-run.",
  );
  process.exit(1);
}
if (!STRIPE_KEY.startsWith("sk_test_")) {
  console.error(
    "STRIPE_SECRET_KEY does not start with sk_test_ — refusing to run against anything that isn't a test-mode key.",
  );
  process.exit(1);
}

// Node's default https-based HTTP client doesn't honor HTTPS_PROXY; this
// container's egress goes through a proxy, so use fetch (set
// NODE_USE_ENV_PROXY=1 when running) instead of Stripe's default client.
const stripe = new Stripe(STRIPE_KEY, {
  httpClient: Stripe.createFetchHttpClient(),
});

const EVENT_NAME = "screen_checks_spike";
const PRODUCT_NAME = "Screen check (spike)";

type StepStatus = "OK" | "FAILED";
interface StepResult {
  step: number;
  name: string;
  status: StepStatus;
  detail: string;
}
const results: StepResult[] = [];

function record(step: number, name: string, status: StepStatus, detail: string) {
  results.push({ step, name, status, detail });
}

function errorMessage(err: unknown): string {
  if (err instanceof Stripe.errors.StripeError) {
    const parts = [err.type, err.code, err.message].filter(Boolean);
    return parts.join(" | ");
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function money(amountInCents: number | null | undefined, currency: string): string {
  if (amountInCents === null || amountInCents === undefined) return "n/a";
  return `${(amountInCents / 100).toFixed(2)} ${currency.toUpperCase()}`;
}

function secondsSince(fromMs: number, toMs: number | undefined): string {
  if (toMs === undefined) return "n/a";
  return `${((toMs - fromMs) / 1000).toFixed(1)}s`;
}

async function main() {
  // -------------------------------------------------------------------------
  // Step 1: find meter + USD graduated metered price from spike 1, or
  // recreate them exactly as spike.ts did.
  // -------------------------------------------------------------------------
  let meter: Stripe.Billing.Meter | undefined;
  let price: Stripe.Price | undefined;
  try {
    const meters = await stripe.billing.meters.list({ limit: 100 });
    meter = meters.data.find((m) => m.event_name === EVENT_NAME);
    if (meter) {
      console.log(`Step 1: found existing meter ${meter.id}`);
    } else {
      meter = await stripe.billing.meters.create({
        display_name: "Screen checks (spike)",
        event_name: EVENT_NAME,
        default_aggregation: { formula: "sum" },
        customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
      });
      console.log(`Step 1: no existing meter — created ${meter.id}`);
    }

    const products = await stripe.products.list({ limit: 100 });
    for (const p of products.data) {
      if (p.name !== PRODUCT_NAME) continue;
      const prices = await stripe.prices.list({ product: p.id, limit: 20 });
      const match = prices.data.find(
        (pr) =>
          pr.currency === "usd" &&
          pr.billing_scheme === "tiered" &&
          pr.tiers_mode === "graduated" &&
          pr.recurring?.usage_type === "metered" &&
          (pr.recurring as any)?.meter === meter!.id,
      );
      if (match) {
        price = match;
        break;
      }
    }

    if (price) {
      console.log(`Step 1: found existing matching price ${price.id}`);
    } else {
      const product = await stripe.products.create({ name: PRODUCT_NAME });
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
        recurring: { interval: "month", usage_type: "metered", meter: meter.id },
      });
      console.log(`Step 1: no matching price found — recreated product ${product.id}, price ${price.id}`);
    }
    record(1, "Find/recreate meter + price", "OK", `${meter.id} / ${price.id}`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 1 FAILED: ${msg}`);
    record(1, "Find/recreate meter + price", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 2: customer without a test clock (real time), payment method
  // -------------------------------------------------------------------------
  let customer: Stripe.Customer | undefined;
  try {
    customer = await stripe.customers.create({
      name: "Maya Chen (demo)",
      email: "maya.chen+demo@example.com",
      address: {
        line1: "1 Market Street",
        line2: "Suite 400",
        city: "San Francisco",
        state: "CA",
        postal_code: "94105",
        country: "US",
      },
    });
    // pm_card_visa mints a NEW PaymentMethod every time it's used — reuse
    // the id attach() returns, never the raw token string.
    const paymentMethod = await stripe.paymentMethods.attach("pm_card_visa", {
      customer: customer.id,
    });
    await stripe.customers.update(customer.id, {
      invoice_settings: { default_payment_method: paymentMethod.id },
    });
    console.log(`Step 2: created customer ${customer.id}, default payment method ${paymentMethod.id}`);
    record(2, "Create customer (real time) + payment method", "OK", `${customer.id} / ${paymentMethod.id}`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 2 FAILED: ${msg}`);
    record(2, "Create customer (real time) + payment method", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 3: subscription with billing_thresholds.amount_gte = 10040 ($100.40)
  // -------------------------------------------------------------------------
  let subscription: Stripe.Subscription | undefined;
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 2");
    if (!price) throw new Error("Missing dependency: no price from step 1");
    subscription = await stripe.subscriptions.create({
      customer: customer.id,
      items: [{ price: price.id }],
      billing_thresholds: { amount_gte: 10040 },
    });
    console.log(`Step 3: created subscription ${subscription.id} with billing_thresholds.amount_gte=10040`);
    record(3, "Subscription with billing_thresholds=$100.40", "OK", subscription.id);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 3 FAILED: ${msg}`);
    record(3, "Subscription with billing_thresholds=$100.40", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 4: seed prior usage (one event, value 480), poll event summaries
  // -------------------------------------------------------------------------
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 2");
    if (!meter) throw new Error("Missing dependency: no meter from step 1");

    const seedIdentifier = `spike2-seed-${Date.now()}`;
    await stripe.billing.meterEvents.create({
      event_name: EVENT_NAME,
      identifier: seedIdentifier,
      payload: { stripe_customer_id: customer.id, value: "480" },
    });
    const seedSentAt = Date.now();
    console.log(`Step 4: sent seed meter event (480 units, $96.00) at ${new Date(seedSentAt).toISOString()}`);

    // event_summaries start/end times must align to minute boundaries.
    const startTime = Math.floor(seedSentAt / 1000 / 60) * 60 - 60;
    const endTime = startTime + 7200; // 2-hour window, generously covers the poll

    const POLL_INTERVAL_MS = 10000;
    const MAX_POLLS = 18; // up to 3 minutes
    let reflectedAt: number | undefined;
    for (let i = 0; i < MAX_POLLS; i++) {
      const summaries = await stripe.billing.meters.listEventSummaries(meter.id, {
        customer: customer.id,
        start_time: startTime,
        end_time: endTime,
      });
      const total = summaries.data.reduce((sum, s) => sum + s.aggregated_value, 0);
      console.log(`Step 4: poll ${i + 1} (+${secondsSince(seedSentAt, Date.now())}): aggregated_value so far = ${total}`);
      if (total >= 480) {
        reflectedAt = Date.now();
        break;
      }
      await sleep(POLL_INTERVAL_MS);
    }

    if (reflectedAt === undefined) {
      throw new Error(`Seeded 480 units not reflected in meter event summaries within poll budget`);
    }
    const elapsed = secondsSince(seedSentAt, reflectedAt);
    console.log(`Step 4: seeded usage reflected after ${elapsed}`);
    record(4, "Seed 480 units, poll event summaries", "OK", `reflected after ${elapsed}`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 4 FAILED: ${msg}`);
    record(4, "Seed 480 units, poll event summaries", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 5: simulate demo — 24 sequential events of value 1
  // -------------------------------------------------------------------------
  let lastEventAt: number | undefined;
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 2");
    const baseTs = Date.now();
    for (let n = 1; n <= 24; n++) {
      await stripe.billing.meterEvents.create({
        event_name: EVENT_NAME,
        identifier: `spike2-demo-${baseTs}-screen-${n}`,
        payload: { stripe_customer_id: customer.id, value: "1" },
      });
      lastEventAt = Date.now();
    }
    console.log(`Step 5: sent 24/24 demo events; last event at ${new Date(lastEventAt!).toISOString()}`);
    record(5, "Send 24 demo events (total now 504 units)", "OK", `last event at ${new Date(lastEventAt!).toISOString()}`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 5 FAILED: ${msg}`);
    record(5, "Send 24 demo events (total now 504 units)", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 6: poll invoices every 10s for up to 15 minutes, measuring from
  // the last meter event: first non-zero invoice, finalized, paid.
  // -------------------------------------------------------------------------
  let thresholdInvoiceId: string | undefined;
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 2");
    if (lastEventAt === undefined) throw new Error("Missing dependency: no last event timestamp from step 5");

    const POLL_INTERVAL_MS = 10000;
    const MAX_POLLS = 90; // 15 minutes
    let nonZeroAt: number | undefined;
    let finalizedAt: number | undefined;
    let paidAt: number | undefined;

    for (let i = 0; i < MAX_POLLS; i++) {
      const invoices = await stripe.invoices.list({ customer: customer.id, limit: 10 });
      const candidate = invoices.data.find((inv) => inv.total > 0);
      const now = Date.now();
      if (candidate) {
        thresholdInvoiceId = candidate.id;
        if (nonZeroAt === undefined) nonZeroAt = now;
        if (finalizedAt === undefined && candidate.status !== "draft") finalizedAt = now;
        if (paidAt === undefined && candidate.status === "paid") paidAt = now;
        console.log(
          `Step 6: poll ${i + 1} (+${secondsSince(lastEventAt, now)}): invoice ${candidate.id} status=${candidate.status} total=${money(candidate.total, candidate.currency)}`,
        );
        if (paidAt !== undefined) break;
      } else {
        console.log(`Step 6: poll ${i + 1} (+${secondsSince(lastEventAt, now)}): no non-zero invoice yet`);
      }
      await sleep(POLL_INTERVAL_MS);
    }

    if (!thresholdInvoiceId) {
      throw new Error(`No non-zero invoice appeared within the 15-minute poll budget`);
    }

    const summary =
      `appeared=+${secondsSince(lastEventAt, nonZeroAt)} ` +
      `finalized=+${secondsSince(lastEventAt, finalizedAt)} ` +
      `paid=+${secondsSince(lastEventAt, paidAt)}`;
    console.log(`Step 6: ${summary}`);
    record(6, "Poll invoices: appear/finalize/paid timings", paidAt !== undefined ? "OK" : "FAILED", summary);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 6 FAILED: ${msg}`);
    record(6, "Poll invoices: appear/finalize/paid timings", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 7: print the invoice's line items, confirm tier 1 + tier 2 split
  // -------------------------------------------------------------------------
  try {
    if (!thresholdInvoiceId) throw new Error("Missing dependency: no invoice id from step 6");
    const invoice = await stripe.invoices.retrieve(thresholdInvoiceId);
    console.log(`Step 7: invoice ${invoice.id} (status: ${invoice.status})`);
    console.log(`  amount_due: ${money(invoice.amount_due, invoice.currency)}, amount_paid: ${money(invoice.amount_paid, invoice.currency)}`);
    for (const line of invoice.lines.data) {
      console.log(
        `    - ${line.description ?? "(no description)"} | qty: ${line.quantity ?? "n/a"} | amount: ${money(line.amount, invoice.currency)}`,
      );
    }
    const tier1 = invoice.lines.data.find((l) => l.quantity === 500);
    const tier2 = invoice.lines.data.find((l) => l.quantity === 4);
    const tiersOk = !!tier1 && !!tier2 && tier1.amount === 10000 && tier2.amount === 48;
    if (tiersOk) {
      console.log("Step 7: confirmed — tier 1 (500 units, $100.00) and tier 2 (4 units, $0.48) are separate lines");
      record(7, "Confirm tier 1 + tier 2 line items", "OK", "tier1=500@$100.00, tier2=4@$0.48 confirmed");
    } else {
      console.log("Step 7: tier split did NOT match the expected shape — see line items above");
      record(7, "Confirm tier 1 + tier 2 line items", "FAILED", "tier split did not match expected 500@$100.00 / 4@$0.48");
    }
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 7 FAILED: ${msg}`);
    record(7, "Confirm tier 1 + tier 2 line items", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Summary table
  // -------------------------------------------------------------------------
  console.log("\n=== SUMMARY ===");
  console.log("step | status | name | detail");
  for (const r of results) {
    console.log(`${r.step} | ${r.status} | ${r.name} | ${r.detail}`);
  }
}

main().catch((err) => {
  console.error("Unexpected top-level failure:", errorMessage(err));
  process.exit(1);
});

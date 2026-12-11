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

async function main() {
  console.log(`Using Stripe account currency check and test-mode key prefix: ${STRIPE_KEY.slice(0, 11)}...`);

  // -------------------------------------------------------------------------
  // Step 1: billing meter
  // -------------------------------------------------------------------------
  let meter: Stripe.Billing.Meter | undefined;
  try {
    const existing = await stripe.billing.meters.list({ limit: 100 });
    meter = existing.data.find((m) => m.event_name === EVENT_NAME);
    if (meter) {
      console.log(`Step 1: reusing existing meter ${meter.id}`);
    } else {
      meter = await stripe.billing.meters.create({
        display_name: "Screen checks (spike)",
        event_name: EVENT_NAME,
        default_aggregation: { formula: "sum" },
        customer_mapping: { type: "by_id", event_payload_key: "stripe_customer_id" },
      });
      console.log(`Step 1: created meter ${meter.id}`);
    }
    record(1, "Create/reuse billing meter", "OK", meter.id);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 1 FAILED: ${msg}`);
    record(1, "Create/reuse billing meter", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 2: product + graduated metered price
  // -------------------------------------------------------------------------
  let price: Stripe.Price | undefined;
  try {
    if (!meter) throw new Error("Missing dependency: no meter from step 1");
    const product = await stripe.products.create({ name: "Screen check (spike)" });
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
        usage_type: "metered",
        meter: meter.id,
      },
    });
    console.log(`Step 2: created product ${product.id}, price ${price.id}`);
    record(2, "Create product + graduated metered price", "OK", `${product.id} / ${price.id}`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 2 FAILED: ${msg}`);
    record(2, "Create product + graduated metered price", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 3: test clock + customer
  // -------------------------------------------------------------------------
  let testClock: Stripe.TestHelpers.TestClock | undefined;
  let customer: Stripe.Customer | undefined;
  try {
    testClock = await stripe.testHelpers.testClocks.create({
      frozen_time: Math.floor(Date.now() / 1000),
      name: "spike-clock",
    });
    customer = await stripe.customers.create({
      name: "Maya Chen",
      email: "maya.chen+spike@example.com",
      test_clock: testClock.id,
      address: {
        line1: "1 Market Street",
        line2: "Suite 400",
        city: "San Francisco",
        state: "CA",
        postal_code: "94105",
        country: "US",
      },
    });
    console.log(`Step 3: created test clock ${testClock.id}, customer ${customer.id}`);
    record(3, "Create test clock + customer", "OK", `${testClock.id} / ${customer.id}`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 3 FAILED: ${msg}`);
    record(3, "Create test clock + customer", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 4: attach payment method, set as default
  // -------------------------------------------------------------------------
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    // The pm_card_visa test token mints a NEW PaymentMethod object each time
    // it's used, so we must reuse the id attach() returns rather than the
    // literal token string when setting the default payment method.
    const paymentMethod = await stripe.paymentMethods.attach("pm_card_visa", {
      customer: customer.id,
    });
    await stripe.customers.update(customer.id, {
      invoice_settings: { default_payment_method: paymentMethod.id },
    });
    console.log(`Step 4: attached ${paymentMethod.id} to ${customer.id} and set as default`);
    record(4, "Attach + default payment method", "OK", paymentMethod.id);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 4 FAILED: ${msg}`);
    record(4, "Attach + default payment method", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 5: Checkout Session in setup mode
  // -------------------------------------------------------------------------
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "setup",
      customer: customer.id,
      currency: "usd",
      success_url: "https://example.com",
      cancel_url: "https://example.com",
    });
    console.log(`Step 5: checkout session URL: ${checkoutSession.url}`);
    record(5, "Checkout Session (setup mode)", "OK", checkoutSession.id);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 5 FAILED: ${msg}`);
    record(5, "Checkout Session (setup mode)", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 6: subscription with billing_thresholds, falling back without it
  // -------------------------------------------------------------------------
  let subscription: Stripe.Subscription | undefined;
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    if (!price) throw new Error("Missing dependency: no price from step 2");
    try {
      subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: price.id }],
        billing_thresholds: { amount_gte: 500 },
      });
      console.log(`Step 6: created subscription ${subscription.id} with billing_thresholds.amount_gte=500`);
      record(6, "Subscription with billing_thresholds", "OK", `${subscription.id} (threshold accepted)`);
    } catch (thresholdErr) {
      const thresholdMsg = errorMessage(thresholdErr);
      console.error(`Step 6: billing_thresholds rejected: ${thresholdMsg}`);
      subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items: [{ price: price.id }],
      });
      console.log(`Step 6: created subscription ${subscription.id} WITHOUT billing_thresholds`);
      record(
        6,
        "Subscription with billing_thresholds",
        "OK",
        `${subscription.id} (threshold rejected: ${thresholdMsg}; created without it)`,
      );
    }
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 6 FAILED: ${msg}`);
    record(6, "Subscription with billing_thresholds", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 7: billing credit grant
  // -------------------------------------------------------------------------
  let creditGrant: Stripe.Billing.CreditGrant | undefined;
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    creditGrant = await stripe.billing.creditGrants.create({
      customer: customer.id,
      category: "promotional",
      amount: {
        type: "monetary",
        monetary: { currency: "usd", value: 100 },
      },
      applicability_config: {
        scope: { price_type: "metered" },
      },
    });
    console.log(`Step 7: created credit grant ${creditGrant.id} ($1.00 promotional, metered-applicable)`);
    record(7, "Billing credit grant ($1.00)", "OK", creditGrant.id);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 7 FAILED: ${msg}`);
    record(7, "Billing credit grant ($1.00)", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 8: send 30 meter events sequentially
  // -------------------------------------------------------------------------
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    const baseTs = Date.now();
    let sent = 0;
    for (let n = 1; n <= 30; n++) {
      const identifier = `spike-${baseTs}-screen-${n}`;
      await stripe.billing.meterEvents.create({
        event_name: EVENT_NAME,
        identifier,
        payload: {
          stripe_customer_id: customer.id,
          value: "1",
        },
      });
      sent++;
    }
    console.log(`Step 8: sent ${sent}/30 meter events for ${customer.id}`);
    record(8, "Send 30 meter events", "OK", `${sent}/30 sent`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 8 FAILED: ${msg}`);
    record(8, "Send 30 meter events", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 9: advance test clock by 1 month + 1 day, poll until ready
  // -------------------------------------------------------------------------
  try {
    if (!testClock) throw new Error("Missing dependency: no test clock from step 3");
    const current = new Date(testClock.frozen_time * 1000);
    const target = new Date(current);
    target.setUTCMonth(target.getUTCMonth() + 1);
    target.setUTCDate(target.getUTCDate() + 1);
    const targetUnix = Math.floor(target.getTime() / 1000);

    const pollStart = Date.now();
    let clock = await stripe.testHelpers.testClocks.advance(testClock.id, {
      frozen_time: targetUnix,
    });

    const MAX_ATTEMPTS = 240; // ~8 minutes at 2s intervals
    let attempts = 0;
    while (clock.status !== "ready" && attempts < MAX_ATTEMPTS) {
      await sleep(2000);
      clock = await stripe.testHelpers.testClocks.retrieve(testClock.id);
      attempts++;
    }
    const elapsedMs = Date.now() - pollStart;

    if (clock.status !== "ready") {
      throw new Error(`Test clock did not reach 'ready' after ${elapsedMs}ms (status: ${clock.status})`);
    }

    console.log(`Step 9: test clock ready after ${elapsedMs}ms (${(elapsedMs / 1000).toFixed(1)}s)`);
    record(9, "Advance test clock +1mo 1day, poll ready", "OK", `${elapsedMs}ms`);
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 9 FAILED: ${msg}`);
    record(9, "Advance test clock +1mo 1day, poll ready", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 10: list invoices, print newest (or upcoming preview if none)
  // -------------------------------------------------------------------------
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    // billing_thresholds can close out and open a new invoicing period
    // mid-cycle, so "newest" isn't necessarily the invoice with the usage
    // we care about. List several and print all of them for visibility.
    const invoices = await stripe.invoices.list({ customer: customer.id, limit: 10 });

    if (invoices.data.length > 0) {
      console.log(`Step 10: found ${invoices.data.length} invoice(s), newest first:`);
      for (const invoice of invoices.data) {
        console.log(`  --- invoice ${invoice.id} (status: ${invoice.status}, created: ${new Date(invoice.created * 1000).toISOString()}) ---`);
        console.log(`    amount_due: ${money(invoice.amount_due, invoice.currency)}`);
        console.log(`    amount_paid: ${money(invoice.amount_paid, invoice.currency)}`);
        for (const line of invoice.lines.data) {
          console.log(
            `      - ${line.description ?? "(no description)"} | qty: ${line.quantity ?? "n/a"} | amount: ${money(line.amount, invoice.currency)}`,
          );
          const credits = (line as any).pretax_credit_amounts;
          if (Array.isArray(credits) && credits.length > 0) {
            for (const c of credits) {
              console.log(`          credit applied: ${money(c.amount, invoice.currency)} (${c.credit_balance_transaction})`);
            }
          }
        }
      }
      const newest = invoices.data[0];
      record(
        10,
        "List invoices (newest)",
        "OK",
        `${invoices.data.length} invoice(s); newest=${newest.id} status=${newest.status} due=${money(newest.amount_due, newest.currency)}`,
      );
    } else {
      const preview = await stripe.invoices.createPreview({ customer: customer.id });
      console.log(`Step 10: no invoice yet — upcoming preview (status: ${preview.status})`);
      console.log(`  amount_due: ${money(preview.amount_due, preview.currency)}`);
      for (const line of preview.lines.data) {
        console.log(
          `    - ${line.description ?? "(no description)"} | qty: ${line.quantity ?? "n/a"} | amount: ${money(line.amount, preview.currency)}`,
        );
      }
      record(10, "List invoices (newest)", "OK", `no invoice yet; previewed upcoming (due=${money(preview.amount_due, preview.currency)})`);
    }
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 10 FAILED: ${msg}`);
    record(10, "List invoices (newest)", "FAILED", msg);
  }

  // -------------------------------------------------------------------------
  // Step 11: credit balance summary
  // -------------------------------------------------------------------------
  try {
    if (!customer) throw new Error("Missing dependency: no customer from step 3");
    if (!creditGrant) throw new Error("Missing dependency: no credit grant from step 7");
    const summary = await stripe.billing.creditBalanceSummary.retrieve({
      customer: customer.id,
      filter: {
        applicability_scope: { price_type: "metered" },
        type: "credit_grant",
        credit_grant: creditGrant.id,
      },
    });
    console.log(`Step 11: credit balance summary for ${customer.id}:`);
    for (const balance of summary.balances) {
      console.log(
        `  available: ${money(balance.available_balance.monetary?.value, balance.available_balance.monetary?.currency ?? "usd")}, ` +
          `ledger: ${money(balance.ledger_balance.monetary?.value, balance.ledger_balance.monetary?.currency ?? "usd")}`,
      );
    }
    record(11, "Credit balance summary", "OK", JSON.stringify(summary.balances.map((b) => b.available_balance)));
  } catch (err) {
    const msg = errorMessage(err);
    console.error(`Step 11 FAILED: ${msg}`);
    record(11, "Credit balance summary", "FAILED", msg);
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

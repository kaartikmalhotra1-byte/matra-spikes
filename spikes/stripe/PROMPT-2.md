# Stripe spike 2: can a live charge happen during a 3-minute demo?

This is a throwaway experiment, not product code. Work only inside `spikes/stripe/`. Read `spikes/stripe/RESULTS.md` on branch `claude/dreamy-gates-soltdn` first if it is not on this branch; it holds the findings of spike 1.

## Why this spike exists

Spike 1 showed that advancing a test clock by a month takes about 3 minutes, which is too slow to do live in a demo. It also showed that a billing threshold makes Stripe invoice and charge the card mid-period. This spike measures whether a threshold can trigger a real charge, in real time, within a demo, and whether the resulting invoice shows two graduated tiers.

## Setup notes carried over from spike 1

- Read the key from `STRIPE_SECRET_KEY`; same rules as before: test mode only, never written to a file, logged or committed.
- Create the Stripe client with `httpClient: Stripe.createFetchHttpClient()` and run with `NODE_USE_ENV_PROXY=1`, as spike 1 found necessary in this environment.
- Capture the PaymentMethod ID returned by `attach()` and reuse that ID; never reuse the `pm_card_visa` token string.
- Always pass `currency: "usd"` where a currency is accepted.

## Steps

Write `spike2.ts`. Wrap each step in try/catch and log full errors.

1. Find the meter with event name `screen_checks_spike` and the USD graduated metered price created in spike 1 (look them up by event name and product name). If either is missing, recreate them exactly as in spike 1.
2. Create a customer WITHOUT a test clock (real time): name "Maya Chen (demo)", email maya.chen+demo@example.com, a complete US address. Attach `pm_card_visa` and set the returned ID as the default for invoices.
3. Create a subscription with the metered price and `billing_thresholds.amount_gte = 10040` ($100.40).
4. Seed prior usage with ONE meter event of value 480 (that is $96.00 in tier 1, below the threshold). Then poll the meter's event summaries for this customer every 10 seconds until the 480 is reflected, and record how long that took.
5. Simulate a demo run: send 24 meter events of value 1, one after another, each with a unique identifier. Record the timestamp of the last one. The total is now 504 units: 500 at $0.20 ($100.00) plus 4 at $0.12 ($0.48), so $100.48, which crosses the $100.40 threshold.
6. Poll the customer's invoices every 10 seconds for up to 15 minutes. Record, measured from the last meter event: when a non-zero invoice first appears, when it is finalized, and when it is paid.
7. Print that invoice's line items. Confirm whether it shows tier 1 (500 units, $100.00) and tier 2 (4 units, $0.48) as separate lines, and the total.

## Deliverable

Write `spikes/stripe/RESULTS-2.md` answering in plain language:

- How long after the last meter event did the threshold invoice appear, finalize and get paid?
- Is that fast enough to happen inside a 3-minute live demo (under about 60 seconds), or does the demo need a fallback?
- Did the invoice show both graduated tiers as separate lines, with the expected amounts?
- How long did seeded usage take to show up in the meter's summaries?
- Anything that would change how the demo or the billing tab should be built.

Commit `spike2.ts` and `RESULTS-2.md` and push.

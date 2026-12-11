# Stripe live-demo threshold-invoicing spike — results

Script: `spike2.ts`. Ran against the same test-mode, India-registered/INR-default
account as spike 1, reusing the `screen_checks_spike` meter and USD graduated
metered price. No test clock — real time throughout, to answer: **can a
billing threshold trigger a real charge fast enough for a live, ~3-minute demo?**

**Short answer: no. Not close. The automatic threshold-invoicing path took
~9.7 minutes just to produce an invoice, and that invoice then sat unpaid
and unfinalized for the rest of a 15-minute poll. A demo needs a different
mechanism entirely — not a faster poll, a different API call. One exists,
it's fast, and it's described below.**

## Direct answers

**How long after the last meter event did the threshold invoice appear, finalize, and get paid?**

| Milestone (from last meter event) | Time |
|---|---|
| Seeded usage (480 units) reflected in meter event summaries | 73.9s |
| Threshold-triggered invoice **appeared** (status: `draft`) | **581.9s (~9.7 min)** |
| Invoice **finalized** automatically | never — still `draft` after 15 min of polling |
| Invoice **paid** automatically | never |

Step 6 in `spike2.ts` is marked `FAILED` for exactly this reason: it polled
for 15 minutes and the invoice never got past `draft`. This is not a bug in
the script — it's the real, measured behavior of Stripe's automatic
threshold-invoicing job running against real wall-clock time (as opposed to
a test clock, which appears to drive the same job much faster or
synchronously — see spike 1, where the threshold invoice was already `paid`
by the time it was checked).

**Is that fast enough for a 3-minute live demo, or does the demo need a fallback?**

No — not even in the same order of magnitude. ~9.7 minutes to produce a
draft invoice, with no guarantee it ever auto-finalizes or auto-charges in a
useful timeframe, is unusable for a live demo. **The demo needs a fallback,
and a working one was found and verified** (not part of `spike2.ts` — tested
separately against the same account/objects after the main run):

1. **Don't wait for Stripe's automatic threshold job at all.** Poll usage
   into the invoice preview or meter event summaries until it lands
   (observed: ~40–90s lag for a meter event to be aggregated — consistent
   with spike 1's findings).
2. **Force the billing period closed immediately:**
   `stripe.subscriptions.update(subscriptionId, { billing_cycle_anchor: "now" })`.
   This is the documented way to bill a subscription on demand. Verified
   timing: **3.4 seconds** to return, already producing a correctly-priced
   `open` invoice (not `draft` — no finalize step needed, and no description
   errors, because this goes through Stripe's normal invoicing path rather
   than a hand-built one).
3. If the resulting invoice isn't already `paid` (ours was `open`, card not
   yet charged): `stripe.invoices.pay(invoiceId)`. Verified timing: **4.4
   seconds**.

**Total verified time from last meter event to a paid invoice using this
fallback: on the order of 50–100 seconds** (dominated by step 1's usage-
ingestion wait), comfortably inside a 3-minute demo window. **This is the
mechanism the demo should use — not billing thresholds.** Billing thresholds
remain useful for *production* billing (bill customers automatically when
they cross a dollar amount, over whatever timeframe Stripe's job actually
runs on) but are the wrong tool for an on-demand, time-boxed demo.

Two dead ends hit while finding this, worth recording so nobody re-walks them:

- **`stripe.invoices.create({ customer, subscription })` does not pull in
  metered usage.** It produced an invoice with **zero line items** and
  `total: $0.00`. Metered usage only gets attached to an invoice through the
  subscription's own cycle-close logic (automatic period end, threshold, or
  `billing_cycle_anchor: "now"`) — not through a manually created invoice
  object. Don't reach for `invoices.create()` to "bill now."
- **A manually created invoice with no real line items fails to finalize**
  with `StripeInvalidRequestError`: *"As per Indian regulations, export
  transactions require a description."* This is a second, distinct
  India-account restriction beyond the Checkout Session currency issue
  found in spike 1. It did not reproduce on the `billing_cycle_anchor: "now"`
  path, which already satisfies whatever Stripe needs internally. **This
  only matters if something in the product ever manually builds an invoice
  from scratch** (e.g., a custom one-off charge) — if so, set a real
  `description` on it before finalizing, on this account.

**Did the invoice show both tiers as separate lines with the expected amounts?**

Yes. The threshold-triggered invoice (`in_1UlYVTSKyapae4jiwhVLUa1G`) showed:

```
500 × Screen check (spike) (Tier 1 at $0.20 / month) | qty: 500 | amount: $100.00
  4 × Screen check (spike) (Tier 2 at $0.12 / month) | qty: 4   | amount: $0.48
```

Total $100.48 — exactly 500 units in tier 1 ($100.00) plus 4 units in tier 2
($0.48), matching the 504-unit total (480 seeded + 24 demo) and the expected
math. Confirmed in `spike2.ts` step 7. Tiered pricing computation itself is
reliable; the only problem is the automatic invoicing *timing*.

**How long did the seeded usage take to show in the meter summaries?**

73.9 seconds (8 ten-second polls) for a single 480-unit event to be
aggregated and visible via `billing.meters.listEventSummaries`. Consistent
with the ~60s meter-ingestion lag already documented in spike 1's RESULTS.md
— this isn't new, but it's now confirmed against a second, different polling
API (`listEventSummaries` rather than an invoice preview).

## Anything that would change how the demo or billing tab should be built

1. **For the live demo: use `billing_cycle_anchor: "now"`, not billing
   thresholds.** Script the demo as: send usage → poll until usage lands
   (give it up to ~90s, don't assume it's instant) → call
   `subscriptions.update(id, { billing_cycle_anchor: "now" })` → if the
   resulting invoice isn't already `paid`, call `invoices.pay(id)`. Budget
   roughly 60–120 seconds total, not "a few seconds" — the usage-ingestion
   wait is the real bottleneck, not the billing calls themselves.
2. **For production: billing thresholds are fine, but don't build any UI
   or alert that assumes near-real-time invoicing off a threshold.** A
   10-minute (or longer — this was one measurement, not a guaranteed upper
   bound) gap between crossing a threshold and an invoice existing, and an
   apparently indefinite `draft` state after that with no observed
   auto-finalize, means threshold-based invoices should be treated as
   eventually-consistent background events, not something a user-facing
   flow can wait on synchronously.
3. **A `draft` invoice from the threshold job did not auto-advance to
   `open`/`paid` even after sitting untouched for 2+ minutes post-manual-
   finalize with `auto_advance: true` set and a default payment method
   attached.** If production billing ever needs invoices actually collected
   promptly (not just created), don't assume Stripe's background collection
   job will do it fast — consider an explicit `invoices.pay()` call (or a
   webhook-driven one) rather than relying purely on automatic collection.
4. **Never call `invoices.create()` to "bill a subscription now."** It
   silently produces an empty invoice for metered-only subscriptions. This
   is an easy mistake for anyone who hasn't hit it before and will look like
   usage is being lost.
5. **A second India-account-specific restriction exists**, separate from
   spike 1's Checkout Session currency requirement: manually-finalized
   invoices without proper line items can be blocked by Indian export
   regulations requiring a description. Low risk in practice (the
   recommended `billing_cycle_anchor: "now"` path doesn't hit it), but worth
   knowing if any future code path builds invoices by hand.

## Step-by-step summary (spike2.ts run)

| Step | Status | Detail |
|---|---|---|
| 1. Find/recreate meter + price | OK | reused `mtr_test_61VupyAu6xfb7gUdr41SKyapae4ji2Vk` / `price_1UlS9aSKyapae4jictVGS8PZ` |
| 2. Create customer (real time) + payment method | OK | `cus_Vn8bbpT2J8a3sj` / `pm_1UlYKfSKyapae4jixl0tqXbh` |
| 3. Subscription with billing_thresholds=$100.40 | OK | `sub_1UlYKhSKyapae4jiOhy2EZ5C` |
| 4. Seed 480 units, poll event summaries | OK | reflected after 73.9s |
| 5. Send 24 demo events (total 504 units) | OK | last event at 2026-12-11T18:15:42.935Z |
| 6. Poll invoices: appear/finalize/paid timings | **FAILED** | appeared=+581.9s, finalized=n/a, paid=n/a (never progressed past `draft` in 15 min) |
| 7. Confirm tier 1 + tier 2 line items | OK | tier1=500@$100.00, tier2=4@$0.48 confirmed |

Step 6's "FAILED" is the actual finding of this spike, not a bug — it's the
measurement that answers the question the spike was built to answer.

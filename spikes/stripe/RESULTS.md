# Stripe usage-based billing spike — results

Ran against a **test-mode** sandbox on an India-registered Stripe account (default
currency INR). All objects below were created in USD as required. Full run log:
11/11 steps OK on the final run. Script: `spike.ts`.

## Direct answers

**Did setup-mode Checkout work?**
Yes, but it needed one fix the task description didn't anticipate: a setup-mode
Checkout Session on this account requires an explicit `currency: "usd"` param.
Without it, Stripe returns `parameter_missing: Missing required param: currency`.
This is very likely because the account's default currency is INR — Stripe can't
infer a currency for the session from the account, so it has to be passed
explicitly. On a USD-default account this param is normally optional for setup
mode. **Action for the product: always pass `currency` explicitly on Checkout
Sessions — don't rely on account defaults.**

**Were billing thresholds accepted with a meter-based price?**
Yes. `subscription.billing_thresholds.amount_gte = 500` ($5.00) was accepted
on subscription creation with a new-style meter-based metered price (not the
legacy `aggregate_usage` metered price). No error, no fallback needed. It
worked as intended: once reported usage crossed $5 (30 units × $0.20 = $6.00),
Stripe automatically closed the invoicing period early and generated an
invoice — well before the test clock was advanced a full month.

**Was the credit grant created, and was it applied to the invoice?**
Yes to both. A $1.00 promotional credit grant (`applicable to metered prices`)
was created against the customer, and it was automatically applied as a line
item on the threshold-triggered invoice: `credit applied: 1.00 USD` reducing
a $6.00 subtotal to a $5.00 `amount_due`, which was then charged in full to
the attached test Visa card (`amount_paid: 5.00 USD`, status `paid`). The
credit balance summary afterward correctly showed `0.00 USD` available —
the full dollar was consumed by this one invoice.

**What did the invoice show: line items, how the tiers applied, total?**
This is the biggest behavioral finding of the spike — **"the newest invoice"
is the wrong invoice to look at.** Because a billing threshold was set, usage
billing didn't wait for the month to roll over. Three invoices were created
in total for one subscription over one simulated month:

| Invoice (chronological) | Status | Due | What happened |
|---|---|---|---|
| 1. Created at subscription creation | paid | $0.00 | Empty placeholder invoice for period start, 0 qty, 0 usage reported yet. |
| 2. Created when the $5 threshold was crossed | paid | $5.00 | **This is the real invoice.** Line item: `30 × Screen check (spike) — Tier 1 at $0.20/month`, qty 30, amount $6.00. All 30 events landed in tier 1 (0–500 units), so the graduated tiers (501–5,000 at $0.12, >5,000 at $0.08) never kicked in — 30 events isn't enough to reach tier 2. $1.00 credit applied, $5.00 charged to the card. |
| 3. Created when the test clock rolled into the next billing period | paid | $0.00 | New period, zero usage reported in it, auto-closed at $0. This is the invoice `invoices.list(limit: 1)` returns as "newest." |

**Implication for the product:** if the UI or backend logic does
`invoices.list({ customer, limit: 1 })` and assumes index `[0]` is "the
customer's current/latest bill," it will show an empty $0 invoice and hide
the real one whenever thresholds trigger a mid-cycle invoice. **Query by
subscription or invoice status/line-item content, not just "most recent,"
when thresholds are in play.** The script was changed to list and print all
recent invoices rather than just the newest, specifically because of this.

Tier pricing itself worked as configured once triggered: $0.20/unit for
units 1–500 is a flat per-unit tier (not a flat fee), so 30 × $0.20 = $6.00
is correct graduated-tier math for a volume entirely inside tier 1.

**Follow-up check (600 events, separate un-thresholded subscription):** tier
2 math was verified directly against an invoice preview. 600 units produced
`amount_due: $112.00`, split into two distinct invoice line items — `500 ×
Tier 1 at $0.20/month = $100.00` and `100 × Tier 2 at $0.12/month = $12.00` —
confirming graduated tiers compute correctly past the 500-unit boundary.
Note this required a subscription with **no** `billing_thresholds`: the
$5 threshold used elsewhere in this spike would close an invoicing period
at ~25 units (well under 500), so cumulative usage would never reach tier 2
within a single invoice if thresholds were active. **If the product uses
both graduated tiers and billing thresholds together, pick the threshold
value carefully — too low a threshold means customers are invoiced in tier-1-only
chunks and effectively never reach the cheaper tier 2/3 rates.**

Also observed: meter event ingestion has real lag before usage is reflected
in an invoice/preview — in this test, 441 of 600 units were visible after
~25s, and the full 600 only after ~60s. Don't assume a meter event is
queryable immediately after `meterEvents.create()` returns; poll with a
delay before reading usage back.

**Did any error suggest a restriction on India-registered accounts, especially
around USD?**
One concrete restriction surfaced: **Checkout Sessions in setup mode require
an explicit `currency` param on this account** (see above) — the account's
INR default won't do. No other USD/export/international-payments errors
appeared; the meter, product, price, subscription, credit grant, customer
(with full US name/address), and card-charge-in-USD all succeeded without any
currency or cross-border restriction. The `pm_card_visa` test card charged
successfully in USD against an INR-default account with no extra friction.
**This is a meaningfully positive result**: it suggests the product's
core billing flow (USD metered billing, USD credit grants, USD card charges)
is not blocked by the account being India-registered, at least in test mode.
This should still be re-verified in live mode before launch, since Reserve
Bank of India export-of-services rules and card-network cross-border rules
are enforced more strictly outside the Stripe API layer (e.g., at underwriting
or live-mode account review), and test mode does not fully simulate that.

**How long did the test clock take to become ready?**
Across three runs: ~153s, ~183s, and one run that exceeded a (too-short)
8-minute-equivalent initial poll budget. Settled behavior: **roughly 2.5–3
minutes** to advance ~1 month + 1 day on a clock with one subscription, 30
meter events, and 3 invoices to generate. **Build in a generous poll/timeout
budget (5+ minutes) for any code that advances test clocks in CI or test
suites** — it is not instant and the exact time is not guaranteed.

## Other things that would change how billing should be built

1. **Payment method token reuse is a trap.** `pm_card_visa` is a *test token*,
   not a real payment method ID — Stripe mints a brand-new `PaymentMethod`
   object every single time it's used. The first bug this spike hit was
   calling `attach("pm_card_visa", ...)` and then separately setting
   `invoice_settings.default_payment_method: "pm_card_visa"` — the second
   call minted a *second*, unattached PaymentMethod and failed with "customer
   does not have a payment method with the ID ...". Fix: capture the ID
   `attach()` returns and reuse that ID everywhere after. This only matters
   for test tokens; in production code, real payment method IDs are stable
   and this problem doesn't arise — but it's an easy mistake to copy from a
   quickly-written test script into production-adjacent code.
2. **Threshold billing changes invoice cadence, not just invoice content.**
   Teams building dashboards/emails off "latest invoice" need to handle
   mid-cycle, threshold-triggered invoices as first-class events, not edge
   cases — see the "biggest finding" above.
3. **Meter aggregation and billing meters are a separate, newer system from
   legacy `aggregate_usage` metered prices.** This spike used the current
   `billing.meters` + `recurring.meter` API (not the deprecated
   `aggregate_usage` field), which is the correct one for new integrations
   as of this writing.
4. **The Node Stripe SDK's default HTTP client does not honor `HTTPS_PROXY`.**
   Irrelevant to Stripe's actual billing behavior but relevant to anyone
   running this in a proxied/sandboxed environment: the default
   `https`-based client silently fails with `StripeConnectionError`. Had to
   construct the client with `httpClient: Stripe.createFetchHttpClient()`
   and set `NODE_USE_ENV_PROXY=1` for Node's fetch to pick up the proxy.
5. **Tier 2 confirmed, tier 3 still untested.** A 600-unit follow-up check
   (see above) confirmed tier 2 math ($0.12/unit, 501–5,000 range). Tier 3
   (>5,000 units, $0.08/unit) still hasn't been exercised — would need
   5,001+ events in one un-thresholded billing period to verify.

## Step-by-step summary (final run)

| Step | Status | Key IDs / notes |
|---|---|---|
| 1. Billing meter | OK | `mtr_test_61VupyAu6xfb7gUdr41SKyapae4ji2Vk` (reused across runs) |
| 2. Product + graduated metered price | OK | `prod_Vn2E1RBziPJjfE` / `price_1UlS9aSKyapae4jictVGS8PZ` |
| 3. Test clock + customer | OK | `clock_1UlS9bSKyapae4jiCwd38XqH` / `cus_Vn2EUB1N2NJLhG` |
| 4. Attach + default payment method | OK | `pm_1UlS9cSKyapae4ji7QSP7nor` (captured from `attach()`, not the raw token) |
| 5. Checkout Session (setup mode) | OK | required explicit `currency: "usd"` |
| 6. Subscription + billing_thresholds | OK | `sub_1UlS9fSKyapae4ji5mAqJLnh`, threshold accepted on first try |
| 7. Billing credit grant ($1.00) | OK | `credgr_test_61Vuq73ZyIglSMgR741SKyapae4jiMuG` |
| 8. 30 meter events | OK | 30/30 sent sequentially |
| 9. Advance clock +1mo 1day, poll ready | OK | ~183s on final run |
| 10. List invoices | OK | 3 invoices found; the threshold invoice (not the newest) carried the real $6.00 → $5.00 charge |
| 11. Credit balance summary | OK | $0.00 available (fully consumed by the one invoice) |

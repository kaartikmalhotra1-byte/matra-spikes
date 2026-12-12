# Matra build spec

Matra is an AI localisation QA tool for apps launching in Indian languages. A localisation lead uploads screenshots of each screen in each language; Matra checks every screen with deterministic rules and a vision model, shows each defect with evidence a non-reader can act on, and bills per screen check through Stripe usage billing.

The demo customer is Maya, localisation lead at Pocketwise, a US budgeting app launching in Hindi, Tamil and Bengali. The sample app ships with the product (`public/sample/`), with 8 planted bugs across 18 screen-language pairs.

---

## 1. The loop a judge must complete

1. Landing → **Try with the Pocketwise sample**
2. Quote sheet: 6 screens × 3 languages = 18 checks, price, cap → **Approve and add card**
3. Stripe Checkout in setup mode (test card 4242 4242 4242 4242) → back to Matra
4. Webhook activates the workspace: creates the subscription and seeds 490 prior checks for this month
5. Run view: 18 checks, live, findings appear on thumbnails
6. Report: verdict, counts, tabs Confirmed / Needs a human look / Withheld (count only)
7. Issue detail: evidence zoom, rule, confidence, fix hint, **Not a bug** (creates a credit)
8. Billing: usage by language, tier progress, ledger statement → **Close this billing period**
9. Invoice paid within about 10 seconds; webhook toast "Received from Stripe: invoice.paid"; the invoice shows tier 1 (500 checks at $0.20) and tier 2 (remaining checks at $0.12) plus the dispute credit

The 60 to 90 second Stripe usage lag is covered by steps 6 and 7. If usage has not registered when the judge reaches step 8, the button shows "Waiting for Stripe to register usage" with a spinner, and enables itself when it has.

---

## 2. Pricing

| Band (checks per month) | Price per check |
| --- | --- |
| 1 to 500 | $0.20 |
| 501 to 5,000 | $0.12 |
| Above 5,000 | $0.08 |

Graduated tiers: each band is charged at its own rate. The ledger prices each check at its marginal tier using this period's prior usage (490 for the demo workspace), so the in-app statement matches the Stripe invoice. In the demo, 490 prior + 18 checks = 508: the run's checks 1 to 10 cost $0.20 and checks 11 to 18 cost $0.12, so the invoice shows both tiers. Always compute from `prior_units`, never hard-code.

Dispute credit = the price the ledger charged for that check.

---

## 3. Data model (Drizzle, Postgres)

```
workspaces      id, name, is_demo, status (pending | active), stripe_customer_id,
                stripe_subscription_id, payment_method_id, prior_units (int, default 0),
                created_at

runs            id, workspace_id, status (quoted | running | paused_at_cap | done),
                screens (int), languages (text[]), quoted_checks (int), quote_cents,
                cap_cents, meter_event_id (nullable), created_at

checks          id, run_id, screen, lang, image_url, status (pending | done | not_checked),
                billable (bool), price_cents, model, prompt_version, duration_ms, created_at

findings        id, check_id, source (rule | vision), type, tier (confirmed | human | withheld),
                severity (high | medium | low), cells (text[]), string_key, text_seen,
                explanation, fix_hint, confidence (real), evidence_url, disputed_at, created_at

ledger_entries  id, workspace_id, run_id, check_id (nullable), finding_id (nullable),
                type (cap_hold | check_debit | release | dispute_credit), amount_cents (int, signed),
                stripe_ref (nullable), created_at        -- append-only

stripe_events   id (Stripe event id, primary key), type, payload (jsonb), seen_by_ui (bool),
                created_at                                -- idempotency + toasts
```

---

## 4. Stripe

### Setup script: `scripts/stripe-setup.ts` (idempotent; find before create)

- Meter: display name "Screen checks", event name `screen_checks`, aggregation `sum`, customer mapping `stripe_customer_id`
- Product "Matra screen check", description "Matra screen checks: export of services"
- Price: USD, recurring monthly, `usage_type: metered`, linked to the meter, `billing_scheme: tiered`, `tiers_mode: graduated`, tiers as in section 2
- Customer portal configuration: invoice history and payment method update
- Print the IDs; store them as env vars `STRIPE_PRICE_ID` and `STRIPE_METER_EVENT_NAME`

### Flows

**Start demo** `POST /api/demo/start`
Create a workspace (is_demo, status pending) and a Stripe customer: name "Maya Chen", email `maya+{shortid}@pocketwise.example`, a complete US address (Austin, TX). Return the workspace ID.

**Quote and cap** `POST /api/runs`
Body: workspace, screens, languages. Compute quoted checks and quote cents from marginal tiers. Cap = quote × 1.1, rounded up to the next 10 cents. Insert the run (quoted) and a `cap_hold` ledger entry of −cap.

**Checkout** `POST /api/checkout/setup`
Checkout Session: `mode: "setup"`, `currency: "usd"`, customer, `success_url: {origin}/w/{ws}/activated?session_id={CHECKOUT_SESSION_ID}`, `cancel_url` back to the quote.

**Webhook** `POST /api/stripe/webhook` (verify the signature; insert into stripe_events; skip if the ID exists)
- `checkout.session.completed` (setup mode): retrieve the SetupIntent → payment method; set it as the customer's `invoice_settings.default_payment_method`; create the subscription with `STRIPE_PRICE_ID`, `description` set, `collection_method: "charge_automatically"`, no billing thresholds; for demo workspaces send ONE meter event with value 490 and identifier `seed_{workspaceId}` and set prior_units = 490; mark the workspace active.
- `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`: store; the UI shows them as toasts.

**Activation page** `/w/[ws]/activated` polls the workspace every 2 seconds until active, then redirects to the run.

**Meter the run** `POST /api/runs/[id]/meter` (called when the run finishes)
One meter event: event name `screen_checks`, payload `{ stripe_customer_id, value: <billable checks> }`, identifier `run_{runId}`. Save the event reference on the run.

**Dispute** `POST /api/findings/[id]/dispute`
Set disputed_at; insert a `dispute_credit` ledger entry (+price); create a billing credit grant: USD amount = the check's price, category `promotional`, applicability scope `price_type: metered`, name "Disputed check: {screen}, {lang}". Must happen before the period is closed to appear on that invoice.

**Usage registered?** `GET /api/w/[ws]/usage-status`
Read `billing.meters.listEventSummaries` for the customer since the period start; return `registered: true` when the sum equals prior_units + all metered run values.

**Close the period** `POST /api/w/[ws]/close-period` (demo control and billing-tab button)
`subscriptions.update(subId, { billing_cycle_anchor: "now", proration_behavior: "none" })` → find the newest invoice with total > 0 → if status is `open`, `invoices.pay(id)`. Measured: about 3.4 s plus 4.4 s.

**Billing data** `GET /api/w/[ws]/billing`
Ledger sums (live spend, credits, cap remaining), usage by language from checks, and Stripe invoices for the customer with total > 0, each with line items (tier lines), credits applied, status and hosted invoice URL.

**Toasts** `GET /api/w/[ws]/events` returns unseen stripe_events for this customer; the client polls every 3 seconds and marks them seen.

---

## 5. Check pipeline: `POST /api/check`

The browser sends one request per screen-language pair, three at a time. Each request:

1. **Cap check.** Ledger: if this check's price would exceed the remaining cap, return `paused_at_cap` and do nothing else.
2. **Rule checks** (no model), using `strings.json` and the strings on this screen:
   - Wrong script: characters in the translation outside the expected Unicode block (Devanagari U+0900 to U+097F, Bengali U+0980 to U+09FF, Tamil U+0B80 to U+0BFF), ignoring digits, punctuation and placeholders. Severity high.
   - Untranslated: translation equals the English, or more than half its letters are Latin. Severity medium.
   - Placeholder parity: every `{variable}` in the English appears in the translation. Severity high.
   - Broken conjunct (Devanagari only): a zero-width non-joiner U+200C directly after a virama U+094D. Tier: needs a human look. Severity medium.
3. **Vision check.** sharp: resize to at most 1600 px wide; overlay an 8-column by 16-row grid labelled A1 to H16 with a halo. Two calls with the two prompts in `lib/prompts.ts` (copy them from the vision spike), JSON schema output (Anthropic: tool or JSON output; Gemini: `responseMimeType: application/json` with `responseSchema`). If the provider's rate limit is low (free tiers), run checks one at a time and make the second pass optional behind `VISION_PASSES=1|2`; with one pass, a vision finding at confidence 0.8 or above counts as confirmed. Confirmed = both passes agree on type with an overlapping cell; one pass with confidence ≥ 0.5 = human; otherwise withheld.
4. **Evidence.** For each finding with cells, crop the union of cells plus 24 px from the un-gridded image; upload to Vercel Blob. Rule findings without a visual location use the string as evidence.
5. **Severity.** Defaults by type (high: clipped marks, missing glyphs, wrong script, placeholder mismatch; medium: truncation, overlap, untranslated, broken conjunct), raised to high when the string key contains `cta`, `pay` or `amount`.
6. **Save** the check and findings, then insert a `check_debit` ledger entry (−price) and mark the check billable. If anything fails before the report is saved: status `not_checked`, no ledger entry.

Store `model` and `prompt_version` on every check.

**Fix hints** (static by type), for example clipped marks: "Increase line height for this script in the component, or let the container grow vertically."

**Coverage statement** on every report: "Matra checked rendering, missing characters, truncation, overlap, untranslated text, wrong script and placeholders. It did not check meaning, tone or cultural fit."

---

## 6. Screens

Read each Figma frame through the Figma MCP when its link is given. Tokens come from the Figma Variables; defaults below if a frame is missing.

| Route | Screen | Must have |
| --- | --- | --- |
| `/` | Landing and judge mode | One-line value, "Try with the Pocketwise sample", test-card banner |
| `/w/[ws]/quote` | Quote sheet | 6 screens × 3 languages, marginal tier maths, cap, coverage statement; unticking a language updates the quote |
| `/w/[ws]/activated` | Activation | "Connecting to Stripe" until the webhook activates the workspace |
| `/w/[ws]/runs/[run]` | Run, then report | Thumbnail grid with scan sweep and markers; spend meter against cap; then verdict ("4 issues block release"), counts by severity and language, three tier tabs, filters |
| `/w/[ws]/runs/[run]?issue=[id]` | Issue detail (side sheet) | English beside the translated screen, evidence zoom, rule, confidence chip ("2 of 2 checks agree"), fix hint, string key, Not a bug (5-second undo) |
| `/w/[ws]/billing` | Billing | Live spend from the ledger, tier progress (prior 490 included), usage by language, credits, invoices from Stripe (total > 0), "Close this billing period", portal link, toasts |
| (drawer, press `.`) | Demo controls | Close billing period now, Reset demo (new workspace) |

### Default tokens

- Colours: `bg/canvas` #FAFAF8, `bg/surface` #FFFFFF, `bg/subtle` #F3F2EF, `border/default` #E4E2DD, `text/primary` #2B2A28, `text/secondary` #5F5C56, `text/muted` #8A867E, `accent` #3043D0, `accent/subtle` #ECEEFC, `marker` #D4147F (defects only), `danger` #B42318 on #FDECEA, `warning` #93540A on #FDF3E1, `success` #1B6E45 on #E8F4EC
- Type: Anek Latin, Anek Devanagari, Anek Bangla, Anek Tamil (Google Fonts, variable). Display 40/48 and 28/36 at weight 600, width 90; heading 20/28 at 600; body 16/24 and 14/20 at 400; labels 14/20 and 12/16 at 500; mono (JetBrains Mono) 13/20 for keys and 14/20 at 500 for money. Indic line height 1.75 via `[lang]`.
- Confidence tiers by shape, not colour: Confirmed = solid dark chip; Needs a human look = dashed outline chip; Withheld = muted count.
- Magenta appears only on defects. Blue only on things you can act on.

### Motion (Motion library; respect reduced motion)

- Scan sweep across each thumbnail while its check runs; markers appear where findings are
- Evidence zoom: shared `layoutId` from the marker to the magnified crop, 400 to 500 ms
- Spend meter ticks per check, 150 to 250 ms
- Dispute: the issue card collapses toward the billing credit line, 500 to 600 ms
- Toast in 200 ms, holds 4 s

---

## 7. Environment variables

`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PRICE_ID`, `STRIPE_METER_EVENT_NAME`, `VISION_PROVIDER` (`anthropic` or `gemini`), `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`, `MODEL_ID`, `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `NEXT_PUBLIC_APP_URL`.

---

## 8. Build order and gates (Saturday)

| Time | Build | Gate |
| --- | --- | --- |
| 10:00–10:30 | Repo, Next.js scaffold, blank page live on Vercel, env vars, Neon, Drizzle schema, webhook endpoint registered in Stripe | Live URL works |
| 10:30–11:30 | Stripe loop with plain UI: setup script, start demo, quote, setup Checkout, webhook (subscription + seed), meter a fake run, close period, invoice paid shown | **By 12:00 or ask a mentor** |
| 11:30–12:45 | Pipeline: rules, vision adapter, grid, crops, tiers, ledger, cap check, run metering, on the sample | **By 13:30, or ship rules plus one vision pass and stop adding features** |
| 12:45–13:00 | Eat | |
| 13:00–14:30 | Screens from Figma: report, issue detail, quote, billing, landing | |
| 14:30–15:00 | Dispute credit end to end, motion pass, toasts, demo controls | Only if everything above works |
| 15:00–15:15 | Code freeze, 90-second backup recording, README | |
| 15:15–15:50 | Rehearse twice, submit the link | |

---

## 9. Pitch order (hides the Stripe lag)

1. A Hindi Play Store review: the Pay now button is cut off (0:00–0:25)
2. Who pays: localisation leads at apps launching in India (0:25–0:45)
3. Live: sample → quote → card → run (0:45–1:15)
4. Report and issue detail: zoom into the clipped matras, Not a bug (1:15–2:00) ← Stripe registers usage meanwhile
5. Billing → Close this billing period → paid; the two-tier invoice with the credit; flash the Stripe dashboard: "Maya paid in USD; Matra, an Indian business, settled in INR" (2:00–2:30)
6. Why trust it: never beyond the cap, no evidence no charge, disputes credit automatically; batching checks into one charge is what makes cents per check affordable (2:30–2:50)
7. What's next: build pipeline gate; earning the right to block a release (2:50–3:00)

---

## 10. Gotchas already found (do not rediscover)

- Setup-mode Checkout on this account needs `currency: "usd"`.
- `invoices.create()` gives an empty invoice for metered subscriptions.
- Hand-built invoices need a description (Indian export rule).
- Threshold invoicing takes about 10 minutes and stays draft; not used.
- Meter usage takes 60 to 90 seconds to register.
- `pm_card_visa` mints a new payment method every time it is used (test scripts only).
- Each graduated tier is its own invoice line ("Tier 1 at $0.20", "Tier 2 at $0.12").
- Test clocks take about 3 minutes per month advanced; not used in the demo.

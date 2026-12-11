# Stripe spike

This is a throwaway experiment, not product code. Work only inside `spikes/stripe/`.

Set up a minimal Node project here (TypeScript via tsx is fine) with the `stripe` package, and write ONE script, `spike.ts`, that tests whether Stripe usage-based billing works the way my product needs.

## The key

Read the key from the `STRIPE_SECRET_KEY` environment variable. It is a test-mode sandbox key; never use live mode. Never write the key to any file, log it, or commit it. If the variable is missing, or the key does not start with `sk_test_`, stop and tell me.

## The account

This sandbox belongs to an India-registered Stripe account whose default currency is INR. All prices and the credit grant must be in USD, because the product's customers are outside India. Give the test customer a full name and a complete US billing address, since India-registered accounts generally need these for international payments. If any step fails with an error about currency, export rules or international payments, record the exact message. That tells me whether the product can bill in USD from this account.

## Steps

Run each step in order. Wrap every step in try/catch so one failure does not stop the rest, and log the full Stripe error message on failure.

1. Create a billing meter: display name "Screen checks (spike)", event name `screen_checks_spike`, default aggregation `sum`, customer mapping by `stripe_customer_id` in the payload. If a meter with that event name already exists from an earlier run, reuse it.
2. Create a product "Screen check (spike)" and a recurring monthly metered price in USD linked to that meter, with graduated tiers: up to 500 units at $0.20, 501 to 5,000 at $0.12, above 5,000 at $0.08.
3. Create a test clock frozen at the current time, then a customer attached to that test clock: name "Maya Chen", email maya.chen+spike@example.com, a complete US address.
4. Attach the test payment method `pm_card_visa` to the customer and set it as the default for invoices.
5. Create a Checkout Session in `setup` mode for that customer, with success and cancel URLs of https://example.com. Print the session URL. This only checks that setup mode is allowed on this account.
6. Create a subscription for the customer with the metered price and `billing_thresholds.amount_gte = 500` ($5). If Stripe rejects the threshold with a meter-based price, record the error, then create the subscription without it and continue.
7. Create a billing credit grant for the customer: $1.00 USD, category `promotional`, applicable to metered prices.
8. Send 30 meter events with value 1 each, each with a unique identifier `spike-{timestamp}-screen-{n}`. Send them one after another, never in parallel: Stripe allows only one concurrent meter event call per customer per meter.
9. Advance the test clock by 1 month and 1 day. Poll it until its status is `ready`, and record how long that took.
10. List the customer's invoices. For the newest, print: status, every line item (description, quantity, amount), any credit applied from the credit grant, amount due and amount paid. If no invoice exists yet, say so and print the upcoming invoice preview instead.
11. Print the customer's credit balance summary.

At the end, print a summary table: step, OK or FAILED, and the key IDs or error.

## Deliverable

Write `spikes/stripe/RESULTS.md` answering, in plain language:

- Did setup-mode Checkout work?
- Were billing thresholds accepted with a meter-based price?
- Was the credit grant created, and was it applied to the invoice?
- What did the invoice show: line items, how the tiers applied, total?
- Did any error suggest a restriction on India-registered accounts, especially around USD?
- How long did the test clock take to become ready?
- Anything else that would change how the product's billing should be built.

Commit only `spike.ts`, `package.json`, the lockfile and `RESULTS.md`, then push.

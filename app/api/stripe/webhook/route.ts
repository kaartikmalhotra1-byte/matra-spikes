import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { stripe, STRIPE_METER_EVENT_NAME, STRIPE_PRICE_ID } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Webhook". Verify the signature; insert into
// stripe_events; skip if the ID is already seen (idempotency).
export async function POST(req: Request) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  let event: Stripe.Event;
  if (secret && secret !== "whsec_dummy" && sig) {
    try {
      event = stripe.webhooks.constructEvent(body, sig, secret);
    } catch (err) {
      return NextResponse.json({ error: `signature verification failed: ${err}` }, { status: 400 });
    }
  } else {
    // No real webhook secret configured. Dev/demo fallback only: accept
    // the raw event body unverified. Never do this with a real secret set.
    event = JSON.parse(body) as Stripe.Event;
  }

  if (await db.stripeEvents.seen(event.id)) {
    return NextResponse.json({ received: true, duplicate: true });
  }
  await db.stripeEvents.log({
    id: event.id,
    type: event.type,
    payload: event.data.object,
    seenByUi: false,
    createdAt: new Date().toISOString(),
  });

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode === "setup" && session.customer) {
      const customerId = session.customer as string;
      const ws = await db.workspaces.findByCustomerId(customerId);
      if (ws) {
        try {
          const setupIntentId = session.setup_intent as string;
          const setupIntent = await stripe.setupIntents.retrieve(setupIntentId);
          const paymentMethodId = setupIntent.payment_method as string;

          await stripe.customers.update(customerId, {
            invoice_settings: { default_payment_method: paymentMethodId },
          });

          const subscription = await stripe.subscriptions.create({
            customer: customerId,
            items: [{ price: STRIPE_PRICE_ID }],
            description: "Matra screen checks: export of services",
            collection_method: "charge_automatically",
            currency: "usd",
          });

          let priorUnits = ws.priorUnits;
          if (ws.isDemo) {
            await stripe.billing.meterEvents.create({
              event_name: STRIPE_METER_EVENT_NAME,
              payload: { stripe_customer_id: customerId, value: "490" },
              identifier: `seed_${ws.id}`,
            });
            priorUnits = 490;
          }

          await db.workspaces.update(ws.id, {
            status: "active",
            stripeSubscriptionId: subscription.id,
            paymentMethodId,
            priorUnits,
          });
        } catch (err) {
          // Never fail silently: record the real error where the activation
          // poller (GET /api/w/[ws]) and the UI can see it, and return 500
          // so Stripe retries the webhook.
          const message = err instanceof Error ? err.message : "Activation failed.";
          await db.workspaces.update(ws.id, { activationError: message });
          return NextResponse.json({ error: message }, { status: 500 });
        }
      }
    }
  }

  // invoice.finalized / invoice.paid / invoice.payment_failed: stored above
  // for the UI's toast poller (GET /api/w/[ws]/events) to pick up.

  return NextResponse.json({ received: true });
}

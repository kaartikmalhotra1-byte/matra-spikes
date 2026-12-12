import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// Judge-loop step 1: landing -> "Try with the Pocketwise sample" -> here.
// spec/BUILD_SPEC.md section 4, "Start demo". Every click creates a brand
// new workspace and Stripe customer — no shared state between visitors,
// so a judge (or anyone else) can run the whole loop again and again.
export async function POST() {
  const wsId = newId("ws");
  const shortId = wsId.slice(-6);

  try {
    const customer = await stripe.customers.create({
      name: "Maya Chen",
      email: `maya+${shortId}@pocketwise.example`,
      address: {
        line1: "600 Congress Ave",
        city: "Austin",
        state: "TX",
        postal_code: "78701",
        country: "US",
      },
    });

    const ws = await db.workspaces.create({
      id: wsId,
      name: "Demo workspace",
      isDemo: true,
      status: "pending",
      stripeCustomerId: customer.id,
      stripeSubscriptionId: null,
      paymentMethodId: null,
      priorUnits: 0,
      activationError: null,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ workspaceId: ws.id, dbBackend: process.env.DATABASE_URL ? "neon" : "memory" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not start a demo workspace.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// Judge-loop step 1: landing -> "Try with the Pocketwise sample" -> here.
// spec/BUILD_SPEC.md section 4, "Start demo".
export async function POST() {
  const wsId = newId("ws");
  const shortId = wsId.slice(-6);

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

  const ws = db.workspaces.create({
    id: wsId,
    name: "Demo workspace",
    isDemo: true,
    status: "pending",
    stripeCustomerId: customer.id,
    stripeSubscriptionId: null,
    paymentMethodId: null,
    priorUnits: 0,
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ workspaceId: ws.id });
}

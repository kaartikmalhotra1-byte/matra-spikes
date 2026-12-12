import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Close the period". Never invoices.create()
// for a metered subscription — it produces an empty $0 invoice. Billing-
// cycle-anchor reset + invoices.pay is the only path that was proven to
// work on this test account.
export async function POST(_req: Request, { params }: { params: Promise<{ ws: string }> }) {
  const { ws: wsId } = await params;
  const ws = await db.workspaces.get(wsId);
  if (!ws?.stripeSubscriptionId) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  try {
    await stripe.subscriptions.update(ws.stripeSubscriptionId, {
      // This API version's billing_cycle_anchor takes { type: "now" }, not the
      // plain string "now" spec/CLAUDE.md's rule 3/4 were written against.
      billing_cycle_anchor: { type: "now" },
      proration_behavior: "none",
    });

    const invoices = await stripe.invoices.list({ customer: ws.stripeCustomerId!, limit: 5 });
    const newest = invoices.data.filter((inv) => (inv.total ?? 0) > 0).sort((a, b) => b.created - a.created)[0];

    let paid = null;
    if (newest && newest.status === "open") {
      paid = await stripe.invoices.pay(newest.id!);
    }

    return NextResponse.json({ invoiceId: newest?.id ?? null, paid: paid?.status === "paid" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not close the billing period.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

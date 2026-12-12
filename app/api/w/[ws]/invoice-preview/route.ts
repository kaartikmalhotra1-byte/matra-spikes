import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// spec step 4 "ready" state: show exactly the lines Stripe's own
// invoices.createPreview returns for the subscription, no manual math on
// top. This previews only — it creates nothing and charges nothing.
export async function GET(_req: Request, { params }: { params: Promise<{ ws: string }> }) {
  const { ws: wsId } = await params;
  const ws = await db.workspaces.get(wsId);
  if (!ws?.stripeCustomerId || !ws.stripeSubscriptionId) {
    return NextResponse.json({ error: "workspace not found" }, { status: 404 });
  }

  try {
    const preview = await stripe.invoices.createPreview({
      customer: ws.stripeCustomerId,
      subscription: ws.stripeSubscriptionId,
    });
    return NextResponse.json({
      total: preview.total,
      lines: preview.lines.data.map((line) => ({
        description: line.description,
        amount: line.amount,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not preview the invoice.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

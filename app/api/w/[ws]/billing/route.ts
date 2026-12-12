import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Billing data".
export async function GET(_req: Request, { params }: { params: Promise<{ ws: string }> }) {
  const { ws: wsId } = await params;
  const ws = await db.workspaces.get(wsId);
  if (!ws) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  const ledger = await db.ledger.listByWorkspace(ws.id);
  const liveSpendCents = -ledger
    .filter((e) => e.type === "check_debit")
    .reduce((sum, e) => sum + e.amountCents, 0);
  const disputeEntries = ledger.filter((e) => e.type === "dispute_credit");
  const creditsCents = disputeEntries.reduce((sum, e) => sum + e.amountCents, 0);
  const disputedCount = disputeEntries.length;
  const capHeldCents = -ledger
    .filter((e) => e.type === "cap_hold")
    .reduce((sum, e) => sum + e.amountCents, 0);
  const releasedCents = ledger.filter((e) => e.type === "release").reduce((sum, e) => sum + e.amountCents, 0);
  const capRemainingCents = capHeldCents + releasedCents;

  const runs = await db.runs.listByWorkspace(ws.id);
  const usageByLanguage: Record<string, number> = {};
  for (const run of runs) {
    for (const check of await db.checks.listByRun(run.id)) {
      if (check.billable) usageByLanguage[check.lang] = (usageByLanguage[check.lang] ?? 0) + 1;
    }
  }

  let invoices: Array<Record<string, unknown>> = [];
  if (ws.stripeCustomerId) {
    try {
      const list = await stripe.invoices.list({ customer: ws.stripeCustomerId, limit: 10 });
      invoices = list.data
        .filter((inv) => (inv.total ?? 0) > 0)
        .sort((a, b) => b.created - a.created)
        .map((inv) => ({
          id: inv.id,
          status: inv.status,
          total: inv.total,
          hostedInvoiceUrl: inv.hosted_invoice_url,
          lines: inv.lines.data.map((line) => ({
            description: line.description,
            amount: line.amount,
          })),
        }));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load invoices from Stripe.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  return NextResponse.json({
    priorUnits: ws.priorUnits,
    liveSpendCents,
    creditsCents,
    disputedCount,
    capRemainingCents,
    usageByLanguage,
    invoices,
  });
}

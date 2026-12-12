import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Dispute". Must happen before the period is
// closed to appear on that invoice.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const finding = db.findings.get(id);
  if (!finding) return NextResponse.json({ error: "finding not found" }, { status: 404 });
  const check = db.checks.get(finding.checkId);
  if (!check) return NextResponse.json({ error: "check not found" }, { status: 404 });
  const run = db.runs.get(check.runId);
  if (!run) return NextResponse.json({ error: "run not found" }, { status: 404 });
  const ws = db.workspaces.get(run.workspaceId);
  if (!ws?.stripeCustomerId) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  const now = new Date().toISOString();
  db.findings.update(finding.id, { disputedAt: now });

  db.ledger.create({
    id: newId("led"),
    workspaceId: ws.id,
    runId: run.id,
    checkId: check.id,
    findingId: finding.id,
    type: "dispute_credit",
    amountCents: check.priceCents,
    stripeRef: null,
    createdAt: now,
  });

  const creditGrant = await stripe.billing.creditGrants.create({
    customer: ws.stripeCustomerId,
    amount: { type: "monetary", monetary: { currency: "usd", value: check.priceCents } },
    category: "promotional",
    applicability_config: { scope: { price_type: "metered" } },
    name: `Disputed check: ${check.screen}, ${check.lang}`,
  });

  return NextResponse.json({ creditGrantId: creditGrant.id });
}

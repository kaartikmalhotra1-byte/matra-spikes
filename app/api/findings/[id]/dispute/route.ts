import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Dispute". Must happen before the period is
// closed to appear on that invoice.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const finding = await db.findings.get(id);
  if (!finding) return NextResponse.json({ error: "finding not found" }, { status: 404 });
  const check = await db.checks.get(finding.checkId);
  if (!check) return NextResponse.json({ error: "check not found" }, { status: 404 });
  const run = await db.runs.get(check.runId);
  if (!run) return NextResponse.json({ error: "run not found" }, { status: 404 });
  const ws = await db.workspaces.get(run.workspaceId);
  if (!ws?.stripeCustomerId) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  try {
    const creditGrant = await stripe.billing.creditGrants.create({
      customer: ws.stripeCustomerId,
      amount: { type: "monetary", monetary: { currency: "usd", value: check.priceCents } },
      category: "promotional",
      applicability_config: { scope: { price_type: "metered" } },
      name: `Disputed check: ${check.screen}, ${check.lang}`,
    });

    const now = new Date().toISOString();
    await db.findings.update(finding.id, { disputedAt: now });
    await db.ledger.create({
      id: newId("led"),
      workspaceId: ws.id,
      runId: run.id,
      checkId: check.id,
      findingId: finding.id,
      type: "dispute_credit",
      amountCents: check.priceCents,
      stripeRef: creditGrant.id,
      createdAt: now,
    });

    return NextResponse.json({ creditGrantId: creditGrant.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not credit this check.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

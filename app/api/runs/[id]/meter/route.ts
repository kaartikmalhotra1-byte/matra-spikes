import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe, STRIPE_METER_EVENT_NAME } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Meter the run". One meter event per run
// (Stripe allows only one concurrent meter-event call per customer per
// meter, and checks run in parallel) — never one event per check.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = await db.runs.get(id);
  if (!run) return NextResponse.json({ error: "run not found" }, { status: 404 });
  const ws = await db.workspaces.get(run.workspaceId);
  if (!ws?.stripeCustomerId) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  const billableChecks = (await db.checks.listByRun(run.id)).filter((c) => c.billable).length;

  try {
    const meterEvent = await stripe.billing.meterEvents.create({
      event_name: STRIPE_METER_EVENT_NAME,
      payload: { stripe_customer_id: ws.stripeCustomerId, value: String(billableChecks) },
      identifier: `run_${run.id}`,
    });

    await db.runs.update(run.id, { meterEventId: meterEvent.identifier, status: "done" });
    await db.workspaces.update(ws.id, { priorUnits: ws.priorUnits + billableChecks });

    return NextResponse.json({ meterEventId: meterEvent.identifier, billableChecks });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not meter this run with Stripe.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

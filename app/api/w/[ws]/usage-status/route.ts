import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// spec/BUILD_SPEC.md section 4, "Usage registered?". Meter usage takes
// 60-90s to register in Stripe — never read this back for a user-facing
// number, only to flip a "ready to close the period" button.
export async function GET(_req: Request, { params }: { params: Promise<{ ws: string }> }) {
  const { ws: wsId } = await params;
  const ws = await db.workspaces.get(wsId);
  if (!ws?.stripeCustomerId) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  const periodStart = Math.floor(new Date(ws.createdAt).getTime() / 1000);
  const elapsedMs = Date.now() - new Date(ws.createdAt).getTime();

  try {
    const meters = await stripe.billing.meters.list({ limit: 1 });
    const meterId = meters.data[0]?.id;

    let total = 0;
    if (meterId) {
      // No value_grouping_window: Stripe requires start_time/end_time to sit
      // on that window's boundaries (e.g. midnight UTC for "day"), which a
      // workspace created mid-day never does. Omitting it gets one summary
      // row for the whole start_time..end_time range, no alignment needed.
      const result = await stripe.billing.meters.listEventSummaries(meterId, {
        customer: ws.stripeCustomerId,
        start_time: periodStart,
        end_time: Math.floor(Date.now() / 1000),
      });
      total = result.data.reduce((sum, row) => sum + row.aggregated_value, 0);
    }

    const expected = ws.priorUnits;
    return NextResponse.json({ registered: total >= expected, total, expected, elapsedMs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not read usage from Stripe.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";

// Judge-loop step 3: Stripe Checkout in setup mode. spec/BUILD_SPEC.md
// section 4, "Checkout". currency: "usd" is required explicitly — this
// Stripe account is India-registered with INR as its default currency.
export async function POST(req: Request) {
  const { workspaceId, runId } = (await req.json()) as { workspaceId: string; runId: string };
  const ws = await db.workspaces.get(workspaceId);
  if (!ws || !ws.stripeCustomerId) {
    return NextResponse.json({ error: "workspace not found" }, { status: 404 });
  }

  const origin = req.headers.get("origin") ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "setup",
      currency: "usd",
      customer: ws.stripeCustomerId,
      success_url: `${origin}/w/${ws.id}/activated?session_id={CHECKOUT_SESSION_ID}&runId=${runId}`,
      cancel_url: `${origin}/w/${ws.id}/quote`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stripe Checkout could not be started.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

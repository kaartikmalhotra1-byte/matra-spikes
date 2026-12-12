import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// spec/BUILD_SPEC.md section 4, "Toasts". Client polls every 3s and marks seen.
export async function GET() {
  const events = await db.stripeEvents.listUnseenForUi();
  await Promise.all(events.map((e) => db.stripeEvents.markSeen(e.id)));
  return NextResponse.json({
    events: events.map((e) => ({ id: e.id, type: e.type, createdAt: e.createdAt })),
  });
}

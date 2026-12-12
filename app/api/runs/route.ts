import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { priceUnits } from "@/lib/pricing";
import type { Lang, ScreenId } from "@/lib/types";

// Judge-loop step 2: quote sheet. spec/BUILD_SPEC.md section 4, "Quote and cap".
export async function POST(req: Request) {
  const body = (await req.json()) as {
    workspaceId: string;
    screens: ScreenId[];
    languages: Lang[];
  };
  const ws = await db.workspaces.get(body.workspaceId);
  if (!ws) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  const quotedChecks = body.screens.length * body.languages.length;
  const { totalCents: quoteCents } = priceUnits(ws.priorUnits, quotedChecks);
  // Cap = quote x 1.1, rounded up to the next 10 cents.
  const capCents = Math.ceil((quoteCents * 1.1) / 10) * 10;

  const run = await db.runs.create({
    id: newId("run"),
    workspaceId: ws.id,
    status: "quoted",
    screens: body.screens,
    languages: body.languages,
    quotedChecks,
    quoteCents,
    capCents,
    meterEventId: null,
    createdAt: new Date().toISOString(),
  });

  await db.ledger.create({
    id: newId("led"),
    workspaceId: ws.id,
    runId: run.id,
    checkId: null,
    findingId: null,
    type: "cap_hold",
    amountCents: -capCents,
    stripeRef: null,
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ run });
}

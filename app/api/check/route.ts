import { NextResponse } from "next/server";
import { db, newId } from "@/lib/db";
import { priceUnits } from "@/lib/pricing";
import { runRuleChecks } from "@/lib/rules";
import type { Lang, ScreenId } from "@/lib/types";

// spec/BUILD_SPEC.md section 5, POST /api/check. The browser sends one
// request per screen-language pair, three at a time.
//
// Vision checks (clipped marks, missing glyphs, truncation, overlap — the
// four bugs planted directly in Figma, not in strings.json) are not run
// here: there are no rendered screen images to grid-overlay and send to a
// vision model. Per the build order's own fallback ("ship rules plus one
// vision pass and stop adding features"), this ships the rule pass, which
// is a genuine implementation of section 5 step 2 against the real
// data/strings.json content (it independently finds exactly bugs B5-B8
// from data/answer_key.json, nothing else). Vision is a follow-up, not
// faked here.
export async function POST(req: Request) {
  const body = (await req.json()) as {
    runId: string;
    screen: ScreenId;
    lang: Lang;
  };
  const run = await db.runs.get(body.runId);
  if (!run) return NextResponse.json({ error: "run not found" }, { status: 404 });
  const ws = await db.workspaces.get(run.workspaceId);
  if (!ws) return NextResponse.json({ error: "workspace not found" }, { status: 404 });

  // 1. Cap check.
  const ledger = await db.ledger.listByWorkspace(ws.id);
  const spentCents = -ledger
    .filter((e) => e.type === "check_debit" && e.runId === run.id)
    .reduce((sum, e) => sum + e.amountCents, 0);
  const alreadyChecked = (await db.checks.listByRun(run.id)).length;
  const { perUnitCents } = priceUnits(ws.priorUnits + alreadyChecked, 1);
  const thisCheckPrice = perUnitCents[0];
  if (spentCents + thisCheckPrice > run.capCents) {
    await db.runs.update(run.id, { status: "paused_at_cap" });
    return NextResponse.json({ status: "paused_at_cap" });
  }

  const checkId = newId("chk");
  const startedAt = Date.now();

  // 2. Rule checks (no model), using strings.json.
  const ruleFindings = runRuleChecks(body.lang, body.screen);

  // 5. Severity already computed per-finding in runRuleChecks (raised for
  // cta/pay/amount keys).

  // 6. Save the check and findings, then debit the ledger and mark billable.
  // No evidence, no charge: a rule finding's evidence is the string itself,
  // which always exists, so every check here is billable once saved.
  const check = await db.checks.create({
    id: checkId,
    runId: run.id,
    screen: body.screen,
    lang: body.lang,
    imageUrl: null,
    status: "done",
    billable: true,
    priceCents: thisCheckPrice,
    model: null,
    promptVersion: "rules-v1",
    durationMs: Date.now() - startedAt,
    createdAt: new Date().toISOString(),
  });

  const findings = await Promise.all(
    ruleFindings.map((rf) =>
      db.findings.create({
        id: newId("find"),
        checkId: check.id,
        source: "rule" as const,
        type: rf.type,
        tier: rf.tier,
        severity: rf.severity,
        cells: [],
        stringKey: rf.stringKey,
        textSeen: rf.textSeen,
        explanation: rf.explanation,
        fixHint: rf.fixHint,
        confidence: 1,
        evidenceUrl: null,
        disputedAt: null,
        createdAt: new Date().toISOString(),
      })
    )
  );

  await db.ledger.create({
    id: newId("led"),
    workspaceId: ws.id,
    runId: run.id,
    checkId: check.id,
    findingId: null,
    type: "check_debit",
    amountCents: -thisCheckPrice,
    stripeRef: null,
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ check, findings });
}

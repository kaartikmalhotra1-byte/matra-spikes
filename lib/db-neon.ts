import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { desc, eq } from "drizzle-orm";
import { CREATE_TABLES_STATEMENTS, checks, findings, ledgerEntries, runs, stripeEvents, workspaces } from "./schema";
import type { CheckRow, Finding, LedgerEntry, Run, StripeEventLog, Workspace } from "./types";

// A dummy fallback string keeps this module safe to import even when
// DATABASE_URL is unset (lib/db.ts imports both implementations
// statically and picks one); neon() only parses the string here; it
// doesn't connect until the first query, and nothing here is queried
// unless DATABASE_URL was actually set.
const sql = neon(process.env.DATABASE_URL || "postgres://unset/unset");
const dbClient = drizzle(sql);

// CREATE TABLE IF NOT EXISTS on first use of this module per cold start —
// no migration step. Every exported method awaits this once.
let initPromise: Promise<void> | null = null;
function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      for (const statement of CREATE_TABLES_STATEMENTS) {
        await sql.query(statement);
      }
    })();
  }
  return initPromise;
}

export const neonDb = {
  workspaces: {
    get: async (id: string): Promise<Workspace | null> => {
      await ensureInit();
      const rows = await dbClient.select().from(workspaces).where(eq(workspaces.id, id));
      return (rows[0] as Workspace) ?? null;
    },
    create: async (ws: Workspace): Promise<Workspace> => {
      await ensureInit();
      await dbClient.insert(workspaces).values(ws);
      return ws;
    },
    update: async (id: string, patch: Partial<Workspace>): Promise<Workspace | null> => {
      await ensureInit();
      const rows = await dbClient.update(workspaces).set(patch).where(eq(workspaces.id, id)).returning();
      return (rows[0] as Workspace) ?? null;
    },
    findByCustomerId: async (customerId: string): Promise<Workspace | null> => {
      await ensureInit();
      const rows = await dbClient.select().from(workspaces).where(eq(workspaces.stripeCustomerId, customerId));
      return (rows[0] as Workspace) ?? null;
    },
  },
  runs: {
    get: async (id: string): Promise<Run | null> => {
      await ensureInit();
      const rows = await dbClient.select().from(runs).where(eq(runs.id, id));
      return (rows[0] as Run) ?? null;
    },
    create: async (run: Run): Promise<Run> => {
      await ensureInit();
      await dbClient.insert(runs).values(run);
      return run;
    },
    update: async (id: string, patch: Partial<Run>): Promise<Run | null> => {
      await ensureInit();
      const rows = await dbClient.update(runs).set(patch).where(eq(runs.id, id)).returning();
      return (rows[0] as Run) ?? null;
    },
    listByWorkspace: async (workspaceId: string): Promise<Run[]> => {
      await ensureInit();
      return (await dbClient.select().from(runs).where(eq(runs.workspaceId, workspaceId))) as Run[];
    },
  },
  checks: {
    get: async (id: string): Promise<CheckRow | null> => {
      await ensureInit();
      const rows = await dbClient.select().from(checks).where(eq(checks.id, id));
      return (rows[0] as CheckRow) ?? null;
    },
    create: async (check: CheckRow): Promise<CheckRow> => {
      await ensureInit();
      await dbClient.insert(checks).values(check);
      return check;
    },
    update: async (id: string, patch: Partial<CheckRow>): Promise<CheckRow | null> => {
      await ensureInit();
      const rows = await dbClient.update(checks).set(patch).where(eq(checks.id, id)).returning();
      return (rows[0] as CheckRow) ?? null;
    },
    listByRun: async (runId: string): Promise<CheckRow[]> => {
      await ensureInit();
      return (await dbClient.select().from(checks).where(eq(checks.runId, runId))) as CheckRow[];
    },
  },
  findings: {
    get: async (id: string): Promise<Finding | null> => {
      await ensureInit();
      const rows = await dbClient.select().from(findings).where(eq(findings.id, id));
      return (rows[0] as Finding) ?? null;
    },
    create: async (finding: Finding): Promise<Finding> => {
      await ensureInit();
      await dbClient.insert(findings).values(finding);
      return finding;
    },
    update: async (id: string, patch: Partial<Finding>): Promise<Finding | null> => {
      await ensureInit();
      const rows = await dbClient.update(findings).set(patch).where(eq(findings.id, id)).returning();
      return (rows[0] as Finding) ?? null;
    },
    listByCheck: async (checkId: string): Promise<Finding[]> => {
      await ensureInit();
      return (await dbClient.select().from(findings).where(eq(findings.checkId, checkId))) as Finding[];
    },
    listByRun: async (runId: string): Promise<Finding[]> => {
      await ensureInit();
      const rows = await sql`
        SELECT f.* FROM findings f
        JOIN checks c ON c.id = f.check_id
        WHERE c.run_id = ${runId}
      `;
      return rows.map(rowToFinding);
    },
  },
  ledger: {
    create: async (entry: LedgerEntry): Promise<LedgerEntry> => {
      await ensureInit();
      await dbClient.insert(ledgerEntries).values(entry);
      return entry;
    },
    listByWorkspace: async (workspaceId: string): Promise<LedgerEntry[]> => {
      await ensureInit();
      return (await dbClient
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.workspaceId, workspaceId))
        .orderBy(ledgerEntries.createdAt)) as LedgerEntry[];
    },
  },
  stripeEvents: {
    seen: async (id: string): Promise<boolean> => {
      await ensureInit();
      const rows = await dbClient.select().from(stripeEvents).where(eq(stripeEvents.id, id));
      return rows.length > 0;
    },
    log: async (event: StripeEventLog): Promise<StripeEventLog> => {
      await ensureInit();
      await dbClient.insert(stripeEvents).values(event);
      return event;
    },
    listUnseenForUi: async (): Promise<StripeEventLog[]> => {
      await ensureInit();
      return (await dbClient
        .select()
        .from(stripeEvents)
        .where(eq(stripeEvents.seenByUi, false))
        .orderBy(desc(stripeEvents.createdAt))) as StripeEventLog[];
    },
    markSeen: async (id: string): Promise<void> => {
      await ensureInit();
      await dbClient.update(stripeEvents).set({ seenByUi: true }).where(eq(stripeEvents.id, id));
    },
  },
};

function rowToFinding(row: Record<string, unknown>): Finding {
  return {
    id: row.id as string,
    checkId: row.check_id as string,
    source: row.source as Finding["source"],
    type: row.type as string,
    tier: row.tier as Finding["tier"],
    severity: row.severity as Finding["severity"],
    cells: row.cells as string[],
    stringKey: row.string_key as string | null,
    textSeen: row.text_seen as string | null,
    explanation: row.explanation as string,
    fixHint: row.fix_hint as string,
    confidence: row.confidence as number,
    evidenceUrl: row.evidence_url as string | null,
    disputedAt: row.disputed_at as string | null,
    createdAt: row.created_at as string,
  };
}

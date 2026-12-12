import type { CheckRow, Finding, LedgerEntry, Run, StripeEventLog, Workspace } from "./types";

// Fallback store used only when DATABASE_URL is unset. Every method is
// async to match lib/db-neon.ts's interface exactly, even though nothing
// here actually awaits anything. Kept on `global` so Next's dev-server
// module reloads don't reset state mid-demo. On Vercel this is NOT safe
// across serverless instances — see lib/db.ts.

interface Store {
  workspaces: Map<string, Workspace>;
  runs: Map<string, Run>;
  checks: Map<string, CheckRow>;
  findings: Map<string, Finding>;
  ledger: Map<string, LedgerEntry>;
  stripeEvents: Map<string, StripeEventLog>;
}

function createStore(): Store {
  return {
    workspaces: new Map(),
    runs: new Map(),
    checks: new Map(),
    findings: new Map(),
    ledger: new Map(),
    stripeEvents: new Map(),
  };
}

declare global {
  var __matraMemoryStore: Store | undefined;
}

const store = globalThis.__matraMemoryStore ?? createStore();
globalThis.__matraMemoryStore = store;

export const memoryDb = {
  workspaces: {
    get: async (id: string) => store.workspaces.get(id) ?? null,
    create: async (ws: Workspace) => {
      store.workspaces.set(ws.id, ws);
      return ws;
    },
    update: async (id: string, patch: Partial<Workspace>) => {
      const ws = store.workspaces.get(id);
      if (!ws) return null;
      const next = { ...ws, ...patch };
      store.workspaces.set(id, next);
      return next;
    },
    findByCustomerId: async (customerId: string) =>
      [...store.workspaces.values()].find((w) => w.stripeCustomerId === customerId) ?? null,
  },
  runs: {
    get: async (id: string) => store.runs.get(id) ?? null,
    create: async (run: Run) => {
      store.runs.set(run.id, run);
      return run;
    },
    update: async (id: string, patch: Partial<Run>) => {
      const run = store.runs.get(id);
      if (!run) return null;
      const next = { ...run, ...patch };
      store.runs.set(id, next);
      return next;
    },
    listByWorkspace: async (workspaceId: string) =>
      [...store.runs.values()].filter((r) => r.workspaceId === workspaceId),
  },
  checks: {
    get: async (id: string) => store.checks.get(id) ?? null,
    create: async (check: CheckRow) => {
      store.checks.set(check.id, check);
      return check;
    },
    update: async (id: string, patch: Partial<CheckRow>) => {
      const c = store.checks.get(id);
      if (!c) return null;
      const next = { ...c, ...patch };
      store.checks.set(id, next);
      return next;
    },
    listByRun: async (runId: string) => [...store.checks.values()].filter((c) => c.runId === runId),
  },
  findings: {
    get: async (id: string) => store.findings.get(id) ?? null,
    create: async (finding: Finding) => {
      store.findings.set(finding.id, finding);
      return finding;
    },
    update: async (id: string, patch: Partial<Finding>) => {
      const f = store.findings.get(id);
      if (!f) return null;
      const next = { ...f, ...patch };
      store.findings.set(id, next);
      return next;
    },
    listByCheck: async (checkId: string) =>
      [...store.findings.values()].filter((f) => f.checkId === checkId),
    listByRun: async (runId: string) => {
      const checkIds = new Set((await memoryDb.checks.listByRun(runId)).map((c) => c.id));
      return [...store.findings.values()].filter((f) => checkIds.has(f.checkId));
    },
  },
  ledger: {
    create: async (entry: LedgerEntry) => {
      store.ledger.set(entry.id, entry);
      return entry;
    },
    listByWorkspace: async (workspaceId: string) =>
      [...store.ledger.values()]
        .filter((e) => e.workspaceId === workspaceId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  },
  stripeEvents: {
    seen: async (id: string) => store.stripeEvents.has(id),
    log: async (event: StripeEventLog) => {
      store.stripeEvents.set(event.id, event);
      return event;
    },
    listUnseenForUi: async () =>
      [...store.stripeEvents.values()]
        .filter((e) => !e.seenByUi)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    markSeen: async (id: string) => {
      const e = store.stripeEvents.get(id);
      if (e) store.stripeEvents.set(id, { ...e, seenByUi: true });
    },
  },
};

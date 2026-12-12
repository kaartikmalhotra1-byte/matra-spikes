import type { CheckRow, Finding, LedgerEntry, Run, StripeEventLog, Workspace } from "./types";

// No DATABASE_URL is available in this environment, so this is an in-memory
// store shaped like the Drizzle schema in spec/BUILD_SPEC.md section 3.
// Swap for real Drizzle + Neon by giving this module a DATABASE_URL and
// replacing the Map bodies with query calls; every call site above this
// file is unaffected. Kept on `global` so Next's dev-server module reloads
// don't reset state mid-demo.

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
  var __matraStore: Store | undefined;
}

const store = globalThis.__matraStore ?? createStore();
globalThis.__matraStore = store;

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}

export const db = {
  workspaces: {
    get: (id: string) => store.workspaces.get(id) ?? null,
    create: (ws: Workspace) => {
      store.workspaces.set(ws.id, ws);
      return ws;
    },
    update: (id: string, patch: Partial<Workspace>) => {
      const ws = store.workspaces.get(id);
      if (!ws) return null;
      const next = { ...ws, ...patch };
      store.workspaces.set(id, next);
      return next;
    },
    findByCustomerId: (customerId: string) =>
      [...store.workspaces.values()].find((w) => w.stripeCustomerId === customerId) ?? null,
  },
  runs: {
    get: (id: string) => store.runs.get(id) ?? null,
    create: (run: Run) => {
      store.runs.set(run.id, run);
      return run;
    },
    update: (id: string, patch: Partial<Run>) => {
      const run = store.runs.get(id);
      if (!run) return null;
      const next = { ...run, ...patch };
      store.runs.set(id, next);
      return next;
    },
    listByWorkspace: (workspaceId: string) =>
      [...store.runs.values()].filter((r) => r.workspaceId === workspaceId),
  },
  checks: {
    get: (id: string) => store.checks.get(id) ?? null,
    create: (check: CheckRow) => {
      store.checks.set(check.id, check);
      return check;
    },
    update: (id: string, patch: Partial<CheckRow>) => {
      const c = store.checks.get(id);
      if (!c) return null;
      const next = { ...c, ...patch };
      store.checks.set(id, next);
      return next;
    },
    listByRun: (runId: string) => [...store.checks.values()].filter((c) => c.runId === runId),
  },
  findings: {
    get: (id: string) => store.findings.get(id) ?? null,
    create: (finding: Finding) => {
      store.findings.set(finding.id, finding);
      return finding;
    },
    update: (id: string, patch: Partial<Finding>) => {
      const f = store.findings.get(id);
      if (!f) return null;
      const next = { ...f, ...patch };
      store.findings.set(id, next);
      return next;
    },
    listByCheck: (checkId: string) => [...store.findings.values()].filter((f) => f.checkId === checkId),
    listByRun: (runId: string) => {
      const checkIds = new Set(db.checks.listByRun(runId).map((c) => c.id));
      return [...store.findings.values()].filter((f) => checkIds.has(f.checkId));
    },
  },
  ledger: {
    create: (entry: LedgerEntry) => {
      store.ledger.set(entry.id, entry);
      return entry;
    },
    listByWorkspace: (workspaceId: string) =>
      [...store.ledger.values()]
        .filter((e) => e.workspaceId === workspaceId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  },
  stripeEvents: {
    seen: (id: string) => store.stripeEvents.has(id),
    log: (event: StripeEventLog) => {
      store.stripeEvents.set(event.id, event);
      return event;
    },
    listUnseenForUi: () =>
      [...store.stripeEvents.values()]
        .filter((e) => !e.seenByUi)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    markSeen: (id: string) => {
      const e = store.stripeEvents.get(id);
      if (e) store.stripeEvents.set(id, { ...e, seenByUi: true });
    },
  },
};

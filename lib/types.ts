export type Lang = "hi" | "ta" | "bn";
export type ScreenId = "onboarding" | "home" | "pay_bill" | "kyc" | "settings" | "notifications";

export type FindingTier = "confirmed" | "human" | "withheld";
export type FindingSeverity = "high" | "medium" | "low";
export type FindingSource = "rule" | "vision";
export type RunStatus = "quoted" | "running" | "paused_at_cap" | "done";
export type CheckStatus = "pending" | "done" | "not_checked";

export interface Workspace {
  id: string;
  name: string;
  isDemo: boolean;
  status: "pending" | "active";
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  paymentMethodId: string | null;
  priorUnits: number;
  activationError: string | null;
  createdAt: string;
}

export interface Run {
  id: string;
  workspaceId: string;
  status: RunStatus;
  screens: ScreenId[];
  languages: Lang[];
  quotedChecks: number;
  quoteCents: number;
  capCents: number;
  meterEventId: string | null;
  createdAt: string;
}

export interface CheckRow {
  id: string;
  runId: string;
  screen: ScreenId;
  lang: Lang;
  imageUrl: string | null;
  status: CheckStatus;
  billable: boolean;
  priceCents: number;
  model: string | null;
  promptVersion: string | null;
  durationMs: number | null;
  createdAt: string;
}

export interface Finding {
  id: string;
  checkId: string;
  source: FindingSource;
  type: string;
  tier: FindingTier;
  severity: FindingSeverity;
  cells: string[];
  stringKey: string | null;
  textSeen: string | null;
  explanation: string;
  fixHint: string;
  confidence: number;
  evidenceUrl: string | null;
  disputedAt: string | null;
  createdAt: string;
}

export type LedgerEntryType = "cap_hold" | "check_debit" | "release" | "dispute_credit";

export interface LedgerEntry {
  id: string;
  workspaceId: string;
  runId: string | null;
  checkId: string | null;
  findingId: string | null;
  type: LedgerEntryType;
  amountCents: number;
  stripeRef: string | null;
  createdAt: string;
}

export interface StripeEventLog {
  id: string;
  type: string;
  payload: unknown;
  seenByUi: boolean;
  createdAt: string;
}

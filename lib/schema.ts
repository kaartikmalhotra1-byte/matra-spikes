import { boolean, integer, jsonb, pgTable, real, text } from "drizzle-orm/pg-core";
import type { Lang, ScreenId } from "./types";

// Timestamps are stored as ISO strings (text), not native timestamptz,
// so every row round-trips through drizzle as exactly the same shape
// lib/types.ts already declares elsewhere in the app — no call site
// outside lib/db.ts needs to change for the Neon switch.

export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  isDemo: boolean("is_demo").notNull(),
  status: text("status").notNull().$type<"pending" | "active">(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  paymentMethodId: text("payment_method_id"),
  priorUnits: integer("prior_units").notNull(),
  activationError: text("activation_error"),
  createdAt: text("created_at").notNull(),
});

export const runs = pgTable("runs", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  status: text("status").notNull(),
  screens: jsonb("screens").notNull().$type<ScreenId[]>(),
  languages: jsonb("languages").notNull().$type<Lang[]>(),
  quotedChecks: integer("quoted_checks").notNull(),
  quoteCents: integer("quote_cents").notNull(),
  capCents: integer("cap_cents").notNull(),
  meterEventId: text("meter_event_id"),
  createdAt: text("created_at").notNull(),
});

export const checks = pgTable("checks", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  screen: text("screen").notNull().$type<ScreenId>(),
  lang: text("lang").notNull().$type<Lang>(),
  imageUrl: text("image_url"),
  status: text("status").notNull(),
  billable: boolean("billable").notNull(),
  priceCents: integer("price_cents").notNull(),
  model: text("model"),
  promptVersion: text("prompt_version"),
  durationMs: integer("duration_ms"),
  createdAt: text("created_at").notNull(),
});

export const findings = pgTable("findings", {
  id: text("id").primaryKey(),
  checkId: text("check_id").notNull(),
  source: text("source").notNull().$type<"rule" | "vision">(),
  type: text("type").notNull(),
  tier: text("tier").notNull(),
  severity: text("severity").notNull(),
  cells: jsonb("cells").notNull().$type<string[]>(),
  stringKey: text("string_key"),
  textSeen: text("text_seen"),
  explanation: text("explanation").notNull(),
  fixHint: text("fix_hint").notNull(),
  confidence: real("confidence").notNull(),
  evidenceUrl: text("evidence_url"),
  disputedAt: text("disputed_at"),
  createdAt: text("created_at").notNull(),
});

export const ledgerEntries = pgTable("ledger_entries", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  runId: text("run_id"),
  checkId: text("check_id"),
  findingId: text("finding_id"),
  type: text("type").notNull(),
  amountCents: integer("amount_cents").notNull(),
  stripeRef: text("stripe_ref"),
  createdAt: text("created_at").notNull(),
});

export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  payload: jsonb("payload"),
  seenByUi: boolean("seen_by_ui").notNull(),
  createdAt: text("created_at").notNull(),
});

// Neon's HTTP driver runs one statement per query() call, so this is an
// array to execute in sequence, not one semicolon-separated string.
export const CREATE_TABLES_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS workspaces (
    id text PRIMARY KEY,
    name text NOT NULL,
    is_demo boolean NOT NULL,
    status text NOT NULL,
    stripe_customer_id text,
    stripe_subscription_id text,
    payment_method_id text,
    prior_units integer NOT NULL,
    activation_error text,
    created_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS runs (
    id text PRIMARY KEY,
    workspace_id text NOT NULL,
    status text NOT NULL,
    screens jsonb NOT NULL,
    languages jsonb NOT NULL,
    quoted_checks integer NOT NULL,
    quote_cents integer NOT NULL,
    cap_cents integer NOT NULL,
    meter_event_id text,
    created_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS checks (
    id text PRIMARY KEY,
    run_id text NOT NULL,
    screen text NOT NULL,
    lang text NOT NULL,
    image_url text,
    status text NOT NULL,
    billable boolean NOT NULL,
    price_cents integer NOT NULL,
    model text,
    prompt_version text,
    duration_ms integer,
    created_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS findings (
    id text PRIMARY KEY,
    check_id text NOT NULL,
    source text NOT NULL,
    type text NOT NULL,
    tier text NOT NULL,
    severity text NOT NULL,
    cells jsonb NOT NULL,
    string_key text,
    text_seen text,
    explanation text NOT NULL,
    fix_hint text NOT NULL,
    confidence real NOT NULL,
    evidence_url text,
    disputed_at text,
    created_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ledger_entries (
    id text PRIMARY KEY,
    workspace_id text NOT NULL,
    run_id text,
    check_id text,
    finding_id text,
    type text NOT NULL,
    amount_cents integer NOT NULL,
    stripe_ref text,
    created_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS stripe_events (
    id text PRIMARY KEY,
    type text NOT NULL,
    payload jsonb,
    seen_by_ui boolean NOT NULL,
    created_at text NOT NULL
  )`,
];

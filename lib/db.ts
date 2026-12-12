// Backed by Neon Postgres when DATABASE_URL is set (lib/db-neon.ts), with
// tables created idempotently (CREATE TABLE IF NOT EXISTS) on first use —
// no migration step to run. Falls back to an in-memory store only when
// DATABASE_URL is unset (lib/db-memory.ts): fine for local dev, NOT safe
// on Vercel, where routes can run on separate instances with no shared
// memory — a workspace created on one instance would 404 as "not found"
// on the next request if it landed on another. Every method here is
// async either way, so every call site awaits it.
import { memoryDb } from "./db-memory";
import { neonDb } from "./db-neon";

export const db = process.env.DATABASE_URL ? neonDb : memoryDb;

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}

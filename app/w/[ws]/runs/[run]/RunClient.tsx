"use client";

import { useEffect, useMemo, useState } from "react";
import type { Finding, Lang, ScreenId } from "@/lib/types";

const SCREEN_LABEL: Record<ScreenId, string> = {
  onboarding: "Onboarding",
  home: "Home",
  pay_bill: "Pay a bill",
  kyc: "Identity check",
  settings: "Settings",
  notifications: "Notifications",
};
const LANG_LABEL: Record<Lang, string> = { hi: "Hindi", ta: "Tamil", bn: "Bengali" };

interface CheckResult {
  screen: ScreenId;
  lang: Lang;
  findings: Finding[];
  pausedAtCap?: boolean;
}

export function RunClient({
  runId,
  workspaceId,
  screens,
  languages,
  capCents,
}: {
  runId: string;
  workspaceId: string;
  screens: ScreenId[];
  languages: Lang[];
  capCents: number;
}) {
  const pairs = useMemo(() => {
    const out: { screen: ScreenId; lang: Lang }[] = [];
    for (const screen of screens) for (const lang of languages) out.push({ screen, lang });
    return out;
  }, [screens, languages]);

  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(true);
  const [tab, setTab] = useState<"confirmed" | "human" | "withheld">("confirmed");
  const [disputed, setDisputed] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    async function runAll() {
      const CONCURRENCY = 3;
      let i = 0;
      async function worker() {
        while (i < pairs.length) {
          const idx = i;
          i += 1;
          const pair = pairs[idx];
          const res = await fetch("/api/check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ runId, screen: pair.screen, lang: pair.lang }),
          });
          const data = await res.json();
          if (cancelled) return;
          setResults((prev) => [
            ...prev,
            data.status === "paused_at_cap"
              ? { ...pair, findings: [], pausedAtCap: true }
              : { ...pair, findings: data.findings ?? [] },
          ]);
        }
      }
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
      if (!cancelled) {
        setRunning(false);
        await fetch(`/api/runs/${runId}/meter`, { method: "POST" });
      }
    }
    runAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allFindings = results.flatMap((r) => r.findings);
  const bySeverity = { high: 0, medium: 0, low: 0 };
  for (const f of allFindings) bySeverity[f.severity] += 1;
  const blocking = bySeverity.high;
  const pausedAtCap = results.some((r) => r.pausedAtCap);

  const tierFindings = allFindings.filter((f) => {
    const tier = f.tier === "confirmed" ? "confirmed" : f.tier === "human" ? "human" : "withheld";
    return tier === tab;
  });

  const [disputeFailed, setDisputeFailed] = useState<Set<string>>(new Set());

  async function disputeFinding(id: string) {
    setDisputed((prev) => new Set(prev).add(id));
    try {
      const res = await fetch(`/api/findings/${id}/dispute`, { method: "POST" });
      if (!res.ok) {
        setDisputed((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setDisputeFailed((prev) => new Set(prev).add(id));
      }
    } catch {
      setDisputed((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setDisputeFailed((prev) => new Set(prev).add(id));
    }
  }

  if (running) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12">
        <h1 className="text-xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          Checking {pairs.length} screens...
        </h1>
        <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>
          For judges: rule checks run live on every string; billing runs on Stripe test mode.
        </p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {pairs.map((p, idx) => {
            const done = results.find((r) => r.screen === p.screen && r.lang === p.lang);
            return (
              <div
                key={idx}
                className="flex aspect-[9/16] items-center justify-center rounded-md border text-[10px]"
                style={{
                  borderColor: done ? "var(--matra-accent)" : "var(--matra-border-default)",
                  background: done ? "var(--matra-accent-subtle)" : "var(--matra-bg-subtle)",
                  color: "var(--matra-text-secondary)",
                }}
              >
                <div className="text-center">
                  <div>{SCREEN_LABEL[p.screen]}</div>
                  <div>{LANG_LABEL[p.lang]}</div>
                  {done ? <div className="font-semibold">{done.findings.length} found</div> : <div>...</div>}
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
          Spend meter: {results.length} / {pairs.length} checks against a {capCents}c cap.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          {blocking > 0 ? `${blocking} issue${blocking === 1 ? "" : "s"} block release` : "No release-blocking issues"}
        </h1>
        <p className="mt-1 text-sm" style={{ color: "var(--matra-text-secondary)" }}>
          {bySeverity.high} high, {bySeverity.medium} medium, {bySeverity.low} low across {pairs.length} checks.
          {pausedAtCap ? " Run paused at the approved cap." : ""}
        </p>
        <p className="mt-2 text-xs" style={{ color: "var(--matra-text-muted)" }}>
          This version runs rule checks on every translated string. Visual checks (clipped marks,
          missing glyphs, overlap) are next.
        </p>
      </div>

      <div className="flex gap-2 border-b" style={{ borderColor: "var(--matra-border-default)" }}>
        {(["confirmed", "human", "withheld"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="px-3 py-2 text-sm font-medium"
            style={{
              color: tab === t ? "var(--matra-accent)" : "var(--matra-text-secondary)",
              borderBottom: tab === t ? "2px solid var(--matra-accent)" : "2px solid transparent",
            }}
          >
            {t === "confirmed" ? "Confirmed" : t === "human" ? "Needs a human look" : "Withheld"}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {tierFindings.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--matra-text-muted)" }}>No findings in this tab.</p>
        ) : (
          tierFindings.map((f) => (
            <div
              key={f.id}
              className="flex flex-col gap-2 rounded-lg border p-4"
              style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-bg-surface)" }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="rounded px-2 py-0.5 text-xs font-semibold"
                  style={{
                    background: f.severity === "high" ? "var(--matra-danger-bg)" : "var(--matra-warning-bg)",
                    color: f.severity === "high" ? "var(--matra-danger)" : "var(--matra-warning)",
                  }}
                >
                  {f.severity}
                </span>
                <span className="font-mono text-xs" style={{ color: "var(--matra-text-muted)" }}>
                  {f.stringKey}
                </span>
              </div>
              <p className="text-xs font-medium" style={{ color: "var(--matra-text-secondary)" }}>
                {f.tier === "confirmed" ? "Confirmed · rule check" : "Needs a human look · rule check"}
              </p>
              <p className="text-sm" style={{ color: "var(--matra-text-primary)" }}>{f.explanation}</p>
              {f.textSeen ? (
                <p lang="hi" className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
                  &ldquo;{f.textSeen}&rdquo;
                </p>
              ) : null}
              <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>{f.fixHint}</p>
              <div className="flex items-center gap-2">
                {disputeFailed.has(f.id) ? (
                  <p className="text-xs" style={{ color: "var(--matra-danger)" }}>
                    Could not process the refund. Please mention this in your submission notes.
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={disputed.has(f.id) || !!f.disputedAt}
                    onClick={() => disputeFinding(f.id)}
                    className="text-xs underline disabled:no-underline disabled:opacity-50"
                    style={{ color: "var(--matra-accent)" }}
                  >
                    {disputed.has(f.id) || f.disputedAt ? "Credited" : "Not a bug"}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <a href={`/w/${workspaceId}/billing`} className="text-sm underline" style={{ color: "var(--matra-accent)" }}>
        Go to billing →
      </a>
    </div>
  );
}

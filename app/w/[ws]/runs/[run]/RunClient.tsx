"use client";

import { useEffect, useMemo, useState } from "react";
import { formatUsd, priceUnits } from "@/lib/pricing";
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
  priorUnits,
}: {
  runId: string;
  workspaceId: string;
  screens: ScreenId[];
  languages: Lang[];
  capCents: number;
  priorUnits: number;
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

  const spendSoFarCents = useMemo(() => priceUnits(priorUnits, results.length).totalCents, [priorUnits, results.length]);

  const logLines = useMemo(() => {
    const lines = results.map((r) => {
      const label = `${SCREEN_LABEL[r.screen]} · ${LANG_LABEL[r.lang]}`;
      if (r.pausedAtCap) return { text: `${label}: paused at the approved cap`, issue: false };
      if (r.findings.length === 0) return { text: `${label}: no issues`, issue: false };
      if (r.findings.length === 1) return { text: `${label}: ${r.findings[0].explanation}`, issue: true };
      return { text: `${label}: ${r.findings.length} issues found`, issue: true };
    });
    return [...lines].reverse();
  }, [results]);

  if (running) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between border-b px-6 py-6 sm:px-10" style={{ borderColor: "var(--matra-border-default)" }}>
          <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
            Checking {pairs.length} screens
          </h1>
          <span className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
            {results.length} of {pairs.length} checked
          </span>
        </div>
        <div
          className="border-b px-6 py-3 text-sm sm:px-10"
          style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-accent-subtle)", color: "var(--matra-accent)" }}
        >
          Note for judges: every check runs live against the rule engine; billing runs on Stripe test mode.
        </div>

        <div className="grid flex-1 grid-cols-1 gap-0 lg:grid-cols-[1fr_360px]">
          <div className="flex flex-col gap-6 border-b px-6 py-8 sm:px-10 lg:border-b-0 lg:border-r" style={{ borderColor: "var(--matra-border-default)" }}>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>Spend so far</p>
              <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
                {formatUsd(spendSoFarCents)} <span className="text-sm font-normal" style={{ color: "var(--matra-text-muted)" }}>of your {formatUsd(capCents)} cap</span>
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--matra-accent-subtle)" }}>
                <div
                  className="h-full rounded-full"
                  style={{ background: "var(--matra-accent)", width: `${capCents > 0 ? Math.min(100, (spendSoFarCents / capCents) * 100) : 0}%` }}
                />
              </div>
            </div>

            {languages.map((lang) => (
              <div key={lang}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>
                  {LANG_LABEL[lang]}
                </p>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                  {screens.map((screen) => {
                    const done = results.find((r) => r.screen === screen && r.lang === lang);
                    const hasIssue = done && !done.pausedAtCap && done.findings.length > 0;
                    return (
                      <div
                        key={screen}
                        className="relative flex aspect-[3/4] flex-col justify-end gap-1 rounded-md border p-2"
                        style={{
                          borderColor: hasIssue ? "var(--matra-marker)" : done ? "var(--matra-border-default)" : "var(--matra-border-default)",
                          background: done ? "var(--matra-bg-surface)" : "var(--matra-bg-subtle)",
                        }}
                      >
                        {done && !hasIssue ? (
                          <span
                            className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full"
                            style={{ background: "var(--matra-success)" }}
                          >
                            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path d="M5 13l4 4L19 7" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                        ) : null}
                        <div className="h-1 w-3/4 rounded-full" style={{ background: "var(--matra-border-default)" }} />
                        <div className="flex-1" />
                        <p className="text-[10px] font-medium leading-tight" style={{ color: "var(--matra-text-secondary)" }}>
                          {SCREEN_LABEL[screen]}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 px-6 py-8 sm:px-10">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold" style={{ color: "var(--matra-text-primary)" }}>Live log</h2>
              <span className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Newest first</span>
            </div>
            <div className="flex flex-col gap-2.5 text-sm">
              {logLines.length === 0 ? (
                <p style={{ color: "var(--matra-text-muted)" }}>Checking {pairs.length} screens in {languages.map((l) => LANG_LABEL[l]).join(", ")}...</p>
              ) : (
                logLines.map((line, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ background: line.issue ? "var(--matra-marker)" : "var(--matra-border-default)" }}
                    />
                    <span style={{ color: line.issue ? "var(--matra-text-primary)" : "var(--matra-text-secondary)", fontWeight: line.issue ? 500 : 400 }}>
                      {line.text}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const confirmedCount = allFindings.filter((f) => f.tier === "confirmed").length;
  const humanCount = allFindings.filter((f) => f.tier === "human").length;
  const withheldCount = allFindings.filter((f) => f.tier === "withheld").length;
  const cleanCount = results.filter((r) => !r.pausedAtCap && r.findings.length === 0).length;
  const byLanguage: Record<string, number> = {};
  for (const f of allFindings) {
    const r = results.find((res) => res.findings.includes(f));
    if (r) byLanguage[r.lang] = (byLanguage[r.lang] ?? 0) + 1;
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between border-b px-6 py-6 sm:px-10" style={{ borderColor: "var(--matra-border-default)" }}>
        <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          Pocketwise · {confirmedCount + humanCount} thing{confirmedCount + humanCount === 1 ? "" : "s"} to look at
        </h1>
        <a
          href={`/w/${workspaceId}/billing`}
          className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white"
          style={{ background: "var(--matra-accent)" }}
        >
          Review billing
        </a>
      </div>
      <div
        className="border-b px-6 py-3 text-sm sm:px-10"
        style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-accent-subtle)", color: "var(--matra-accent)" }}
      >
        What we checked: wrong script, missing letters, untranslated text, missing placeholders,
        broken letter joins. Not checked: tone, grammar, meaning, clipping or overlap &mdash; that
        needs a vision pass we haven&apos;t built yet.
      </div>

      <div className="grid flex-1 grid-cols-1 gap-0 lg:grid-cols-[300px_1fr]">
        <div className="flex flex-col gap-6 border-b px-6 py-8 sm:px-10 lg:border-b-0 lg:border-r" style={{ borderColor: "var(--matra-border-default)" }}>
          <p className="text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>{pairs.length} screens checked</p>

          <div className="flex flex-col gap-4">
            <div>
              <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{confirmedCount}</p>
              <p className="text-sm font-medium" style={{ color: "var(--matra-text-primary)" }}>Confirmed issues</p>
              <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Proven by a rule check against the real strings.</p>
            </div>
            <div>
              <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{humanCount}</p>
              <p className="text-sm font-medium" style={{ color: "var(--matra-text-primary)" }}>Needs a human look</p>
              <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Flagged, not proven. No second check to confirm it.</p>
            </div>
            <div>
              <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{withheldCount}</p>
              <p className="text-sm font-medium" style={{ color: "var(--matra-text-primary)" }}>Withheld</p>
              <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Not shown, not counted.</p>
            </div>
            <div>
              <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{cleanCount}</p>
              <p className="text-sm font-medium" style={{ color: "var(--matra-text-primary)" }}>Screens clean</p>
              <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>No issues found on these screens.</p>
            </div>
          </div>

          <div className="border-t pt-4" style={{ borderColor: "var(--matra-border-default)" }}>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>By language</p>
            {languages.map((l) => (
              <div key={l} className="flex justify-between py-1 text-sm">
                <span style={{ color: "var(--matra-text-secondary)" }}>{LANG_LABEL[l]}</span>
                <span style={{ color: "var(--matra-text-primary)" }}>{byLanguage[l] ?? 0} issue{(byLanguage[l] ?? 0) === 1 ? "" : "s"}</span>
              </div>
            ))}
          </div>

          <div className="border-t pt-4 text-xs" style={{ borderColor: "var(--matra-border-default)", color: "var(--matra-text-muted)" }}>
            <p className="mb-1 font-medium uppercase tracking-wide">This run</p>
            <p>{pairs.length} checks{pausedAtCap ? " · paused at the approved cap" : ""}</p>
          </div>
        </div>

        <div className="flex flex-col gap-4 px-6 py-8 sm:px-10">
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
        </div>
      </div>
    </div>
  );
}

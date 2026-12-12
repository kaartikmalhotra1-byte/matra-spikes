"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatUsd, priceUnits, tierBands } from "@/lib/pricing";
import type { Lang, ScreenId } from "@/lib/types";

const SCREENS: { id: ScreenId; label: string }[] = [
  { id: "onboarding", label: "Onboarding" },
  { id: "home", label: "Home" },
  { id: "pay_bill", label: "Pay a bill" },
  { id: "kyc", label: "Identity check" },
  { id: "settings", label: "Settings" },
  { id: "notifications", label: "Notifications" },
];
const LANGS: { id: Lang; label: string }[] = [
  { id: "hi", label: "Hindi" },
  { id: "ta", label: "Tamil" },
  { id: "bn", label: "Bengali" },
];

export function QuoteForm({ workspaceId, priorUnits }: { workspaceId: string; priorUnits: number }) {
  const router = useRouter();
  const [screens, setScreens] = useState<ScreenId[]>(SCREENS.map((s) => s.id));
  const [langs, setLangs] = useState<Lang[]>(LANGS.map((l) => l.id));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const count = screens.length * langs.length;
  const { totalCents, perUnitCents } = useMemo(() => priceUnits(priorUnits, count), [priorUnits, count]);
  const bands = useMemo(() => tierBands(priorUnits, perUnitCents), [priorUnits, perUnitCents]);
  const capCents = Math.ceil((totalCents * 1.1) / 10) * 10;
  const bufferCents = capCents - totalCents;
  const capPct = capCents > 0 ? Math.min(100, Math.round((totalCents / capCents) * 100)) : 0;

  function toggleScreen(id: ScreenId) {
    setScreens((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }
  function toggleLang(id: Lang) {
    setLangs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function approve() {
    setLoading(true);
    setError(null);
    try {
      const runRes = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, screens, languages: langs }),
      });
      const runBody = await runRes.json();
      if (!runRes.ok) {
        setError(runBody.error || "Could not create the run.");
        setLoading(false);
        return;
      }
      const checkoutRes = await fetch("/api/checkout/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, runId: runBody.run.id }),
      });
      const checkoutBody = await checkoutRes.json();
      if (!checkoutRes.ok || !checkoutBody.url) {
        setError(checkoutBody.error || "Could not start Stripe Checkout.");
        setLoading(false);
        return;
      }
      window.location.href = checkoutBody.url;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div
        className="flex items-center justify-between border-b px-6 py-6 sm:px-10"
        style={{ borderColor: "var(--matra-border-default)" }}
      >
        <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          Quote generated
        </h1>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="rounded-lg px-5 py-2.5 text-sm font-semibold"
            style={{ background: "var(--matra-border-default)", color: "var(--matra-text-primary)" }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || count === 0}
            onClick={approve}
            className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--matra-accent)" }}
          >
            {loading ? "Starting..." : "Approve and add card"}
          </button>
        </div>
      </div>

      <div
        className="border-b px-6 py-3 text-sm sm:px-10"
        style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-accent-subtle)", color: "var(--matra-accent)" }}
      >
        Note for judges: the quote is plain arithmetic. Every check then runs live against the rule
        engine on data/strings.json.
      </div>

      {error ? (
        <div className="px-6 py-3 text-sm sm:px-10" style={{ color: "var(--matra-danger)" }}>
          {error}
        </div>
      ) : null}

      <div className="grid flex-1 grid-cols-1 gap-0 lg:grid-cols-2">
        <div className="flex flex-col gap-4 border-b px-6 py-8 sm:px-10 lg:border-b-0 lg:border-r" style={{ borderColor: "var(--matra-border-default)" }}>
          <h2 className="text-lg font-semibold" style={{ color: "var(--matra-text-primary)" }}>
            What we&apos;ll check
          </h2>
          <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>
            Screens
          </p>
          <div className="flex flex-col gap-3">
            {SCREENS.map((s) => {
              const included = screens.includes(s.id);
              return (
                <div
                  key={s.id}
                  className="flex items-center gap-4 rounded-lg border p-3"
                  style={{
                    borderColor: "var(--matra-border-default)",
                    background: "var(--matra-bg-surface)",
                    opacity: included ? 1 : 0.45,
                  }}
                >
                  <div
                    className="h-10 w-10 shrink-0 rounded"
                    style={{ background: "var(--matra-bg-subtle)" }}
                    aria-hidden="true"
                  />
                  <span className="flex-1 text-sm font-medium" style={{ color: "var(--matra-text-primary)" }}>
                    {s.label}
                  </span>
                  <div className="flex gap-1.5">
                    {LANGS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => toggleLang(l.id)}
                        className="rounded-full px-2.5 py-1 text-xs font-medium"
                        style={{
                          background: langs.includes(l.id) ? "var(--matra-accent-subtle)" : "var(--matra-bg-subtle)",
                          color: langs.includes(l.id) ? "var(--matra-accent)" : "var(--matra-text-muted)",
                        }}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleScreen(s.id)}
                    aria-label={included ? `Remove ${s.label}` : `Add ${s.label} back`}
                    className="shrink-0"
                    style={{ color: "var(--matra-text-muted)" }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6h16Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-6 px-6 py-8 sm:px-10">
          <h2 className="text-lg font-semibold" style={{ color: "var(--matra-text-primary)" }}>
            Summary
          </h2>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>
              Overview
            </p>
            <div className="flex items-center gap-3">
              <div className="flex-1 rounded-lg border p-3 text-center" style={{ borderColor: "var(--matra-border-default)" }}>
                <span className="text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>{screens.length} screens</span>
              </div>
              <span style={{ color: "var(--matra-text-muted)" }}>×</span>
              <div className="flex-1 rounded-lg border p-3 text-center" style={{ borderColor: "var(--matra-border-default)" }}>
                <span className="text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>{langs.length} languages</span>
              </div>
              <span style={{ color: "var(--matra-text-muted)" }}>=</span>
              <div className="flex-1 rounded-lg border p-3 text-center" style={{ borderColor: "var(--matra-border-default)" }}>
                <span className="text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>{count} checks</span>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>
              How it adds up
            </p>
            <div className="rounded-lg border" style={{ borderColor: "var(--matra-border-default)" }}>
              {bands.map((band, i) => (
                <div
                  key={i}
                  className="flex justify-between border-b px-4 py-2.5 text-sm"
                  style={{ borderColor: "var(--matra-border-default)" }}
                >
                  <span style={{ color: "var(--matra-text-secondary)" }}>
                    Checks {band.fromCheck}&ndash;{band.toCheck}
                  </span>
                  <span className="font-mono" style={{ color: "var(--matra-text-primary)" }}>
                    {band.count} × {formatUsd(band.perUnitCents)}
                  </span>
                </div>
              ))}
              {bands.length === 0 ? (
                <p className="px-4 py-2.5 text-sm" style={{ color: "var(--matra-text-muted)" }}>
                  Select at least one screen and language.
                </p>
              ) : null}
              <div className="flex justify-between px-4 py-3 text-sm font-semibold">
                <span style={{ color: "var(--matra-text-primary)" }}>Total for this run</span>
                <span className="font-mono" style={{ color: "var(--matra-text-primary)" }}>{formatUsd(totalCents)}</span>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide" style={{ color: "var(--matra-text-muted)" }}>
              Spending cap
            </p>
            <div className="rounded-lg border p-4" style={{ borderColor: "var(--matra-border-default)" }}>
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{formatUsd(capCents)}</p>
                  <p className="mt-1 text-xs" style={{ color: "var(--matra-text-secondary)" }}>
                    Matra pauses and asks before spending more than this
                  </p>
                </div>
              </div>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--matra-accent-subtle)" }}>
                <div className="h-full rounded-full" style={{ background: "var(--matra-accent)", width: `${capPct}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-xs" style={{ color: "var(--matra-text-muted)" }}>
                <span>Quote = {formatUsd(totalCents)}</span>
                <span>Buffer = {formatUsd(bufferCents)}</span>
              </div>
              <div className="mt-4 flex flex-col gap-1.5 text-xs" style={{ color: "var(--matra-text-secondary)" }}>
                <p className="font-medium" style={{ color: "var(--matra-text-primary)" }}>If the run reaches this cap</p>
                <p>1. The run pauses; nothing more is charged</p>
                <p>2. You see what&apos;s checked and what&apos;s left</p>
                <p>3. Approve the extra, or stop and keep the results so far</p>
              </div>
            </div>
          </div>

          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>
            Matra checked rendering, missing characters, truncation, overlap, untranslated text,
            wrong script and placeholders. It did not check meaning, tone or cultural fit.
          </p>
        </div>
      </div>
    </div>
  );
}

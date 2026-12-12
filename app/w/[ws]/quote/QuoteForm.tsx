"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatUsd, priceUnits } from "@/lib/pricing";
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
  const { totalCents } = useMemo(() => priceUnits(priorUnits, count), [priorUnits, count]);
  const capCents = Math.ceil((totalCents * 1.1) / 10) * 10;

  function toggle<T>(list: T[], setList: (v: T[]) => void, id: T) {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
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
    <div className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-12">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          Quote sheet
        </h1>
        <p className="mt-1 text-sm" style={{ color: "var(--matra-text-secondary)" }}>
          Pocketwise, launching in Hindi, Tamil and Bengali.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-8 sm:grid-cols-2">
        <div>
          <h2 className="mb-2 text-sm font-medium" style={{ color: "var(--matra-text-secondary)" }}>
            Screens
          </h2>
          <div className="flex flex-col gap-2">
            {SCREENS.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={screens.includes(s.id)}
                  onChange={() => toggle(screens, setScreens, s.id)}
                />
                {s.label}
              </label>
            ))}
          </div>
        </div>
        <div>
          <h2 className="mb-2 text-sm font-medium" style={{ color: "var(--matra-text-secondary)" }}>
            Languages
          </h2>
          <div className="flex flex-col gap-2">
            {LANGS.map((l) => (
              <label key={l.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={langs.includes(l.id)}
                  onChange={() => toggle(langs, setLangs, l.id)}
                />
                {l.label}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div
        className="flex flex-col gap-2 rounded-lg border p-5"
        style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-bg-surface)" }}
      >
        <div className="flex justify-between text-sm">
          <span style={{ color: "var(--matra-text-secondary)" }}>{count} checks</span>
          <span className="font-mono">{formatUsd(totalCents)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span style={{ color: "var(--matra-text-secondary)" }}>Approved cap (10% buffer)</span>
          <span className="font-mono">{formatUsd(capCents)}</span>
        </div>
      </div>

      <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>
        Matra checked rendering, missing characters, truncation, overlap, untranslated text, wrong
        script and placeholders. It did not check meaning, tone or cultural fit.
      </p>

      {error ? <p className="text-sm" style={{ color: "var(--matra-danger)" }}>{error}</p> : null}

      <button
        type="button"
        disabled={loading || count === 0}
        onClick={approve}
        className="rounded-lg px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
        style={{ background: "var(--matra-accent)" }}
      >
        {loading ? "Starting..." : "Approve and add card"}
      </button>
      <button type="button" className="text-xs underline" style={{ color: "var(--matra-text-muted)" }} onClick={() => router.push("/")}>
        Back to landing
      </button>
    </div>
  );
}

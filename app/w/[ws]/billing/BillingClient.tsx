"use client";

import { useEffect, useState } from "react";
import { formatUsd } from "@/lib/pricing";

interface BillingData {
  priorUnits: number;
  liveSpendCents: number;
  creditsCents: number;
  capRemainingCents: number;
  usageByLanguage: Record<string, number>;
  invoices: Array<{
    id: string;
    status: string;
    total: number;
    hostedInvoiceUrl: string | null;
    lines: Array<{ description: string | null; amount: number }>;
  }>;
}

export function BillingClient({ workspaceId }: { workspaceId: string }) {
  const [data, setData] = useState<BillingData | null>(null);
  const [usageRegistered, setUsageRegistered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [toasts, setToasts] = useState<{ id: string; type: string }[]>([]);

  async function load() {
    const res = await fetch(`/api/w/${workspaceId}/billing`);
    setData(await res.json());
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/w/${workspaceId}/billing`);
      if (!cancelled) setData(await res.json());
    })();
    const usagePoll = setInterval(async () => {
      const res = await fetch(`/api/w/${workspaceId}/usage-status`);
      const d = await res.json();
      if (!cancelled) setUsageRegistered(d.registered);
    }, 5000);
    const eventPoll = setInterval(async () => {
      const res = await fetch(`/api/w/${workspaceId}/events`);
      const d = await res.json();
      if (cancelled || !d.events?.length) return;
      setToasts((prev) => [...prev, ...d.events]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => !d.events.some((e: { id: string }) => e.id === t.id))), 4000);
      load();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(usagePoll);
      clearInterval(eventPoll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  async function closePeriod() {
    setClosing(true);
    await fetch(`/api/w/${workspaceId}/close-period`, { method: "POST" });
    await load();
    setClosing(false);
  }

  if (!data) return <div className="px-6 py-12 text-sm">Loading...</div>;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12">
      <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
        Billing
      </h1>

      <div
        className="grid grid-cols-3 gap-4 rounded-lg border p-5"
        style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-bg-surface)" }}
      >
        <div>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Live spend</p>
          <p className="font-mono text-lg">{formatUsd(data.liveSpendCents)}</p>
        </div>
        <div>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Credits</p>
          <p className="font-mono text-lg">{formatUsd(data.creditsCents)}</p>
        </div>
        <div>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>Cap remaining</p>
          <p className="font-mono text-lg">{formatUsd(data.capRemainingCents)}</p>
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium" style={{ color: "var(--matra-text-secondary)" }}>
          Usage by language (this period: {data.priorUnits} prior checks included)
        </h2>
        <div className="flex gap-4 text-sm">
          {Object.entries(data.usageByLanguage).map(([lang, n]) => (
            <span key={lang} lang={lang}>
              {lang}: {n}
            </span>
          ))}
          {Object.keys(data.usageByLanguage).length === 0 ? (
            <span style={{ color: "var(--matra-text-muted)" }}>No checks run yet.</span>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={closePeriod}
        disabled={closing || !usageRegistered}
        className="rounded-lg px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
        style={{ background: "var(--matra-accent)" }}
      >
        {closing
          ? "Closing..."
          : usageRegistered
            ? "Close this billing period"
            : "Waiting for Stripe to register usage"}
      </button>

      <div>
        <h2 className="mb-2 text-sm font-medium" style={{ color: "var(--matra-text-secondary)" }}>
          Invoices
        </h2>
        {data.invoices.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--matra-text-muted)" }}>No invoices yet.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {data.invoices.map((inv) => (
              <div
                key={inv.id}
                className="rounded-lg border p-4 text-sm"
                style={{ borderColor: "var(--matra-border-default)" }}
              >
                <div className="flex justify-between">
                  <span className="font-medium">{inv.status}</span>
                  <span className="font-mono">{formatUsd(inv.total)}</span>
                </div>
                <ul className="mt-2 flex flex-col gap-1 text-xs" style={{ color: "var(--matra-text-secondary)" }}>
                  {inv.lines.map((line, i) => (
                    <li key={i} className="flex justify-between">
                      <span>{line.description}</span>
                      <span className="font-mono">{formatUsd(line.amount)}</span>
                    </li>
                  ))}
                </ul>
                {inv.hostedInvoiceUrl ? (
                  <a href={inv.hostedInvoiceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs underline" style={{ color: "var(--matra-accent)" }}>
                    View invoice
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="fixed bottom-4 right-4 flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="rounded-lg px-4 py-2 text-xs text-white shadow-lg" style={{ background: "var(--matra-text-primary)" }}>
            Received from Stripe: {t.type}
          </div>
        ))}
      </div>
    </div>
  );
}

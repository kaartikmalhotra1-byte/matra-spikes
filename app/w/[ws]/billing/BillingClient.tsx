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

interface PreviewLine {
  description: string | null;
  amount: number;
}

type PeriodState = "waiting" | "ready" | "paying" | "paid";

export function BillingClient({ workspaceId }: { workspaceId: string }) {
  const [data, setData] = useState<BillingData | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [rawPeriodState, setPeriodState] = useState<PeriodState>("waiting");
  const [preview, setPreview] = useState<{ total: number; lines: PreviewLine[] } | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paidInvoiceId, setPaidInvoiceId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: string; type: string }[]>([]);
  const [usageError, setUsageError] = useState<string | null>(null);

  async function load() {
    const res = await fetch(`/api/w/${workspaceId}/billing`);
    setData(await res.json());
  }

  // waiting -> ready: poll usage-status for the real elapsed time and flip
  // to "ready" once Stripe has registered this period's meter usage.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/w/${workspaceId}/billing`);
      if (!cancelled) setData(await res.json());
    })();

    const usagePoll = setInterval(async () => {
      const res = await fetch(`/api/w/${workspaceId}/usage-status`);
      const d = await res.json();
      if (cancelled) return;
      if (!res.ok) {
        setUsageError(d.error || "Could not check usage with Stripe.");
        return;
      }
      setUsageError(null);
      setElapsedMs(d.elapsedMs ?? 0);
      if (d.registered) {
        setPeriodState((prev) => (prev === "waiting" ? "ready" : prev));
      }
    }, 3000);

    const eventPoll = setInterval(async () => {
      const res = await fetch(`/api/w/${workspaceId}/events`);
      const d = await res.json();
      if (cancelled || !d.events?.length) return;
      setToasts((prev) => [...prev, ...d.events]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => !d.events.some((e: { id: string }) => e.id === t.id))), 4000);
      if (d.events.some((e: { type: string }) => e.type === "invoice.paid")) {
        setPeriodState("paid");
      }
      load();
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(usagePoll);
      clearInterval(eventPoll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  // paid fallback: in case the invoice.paid webhook never arrives, derive
  // "paid" straight from the invoice list the regular billing load already
  // polls (via the eventPoll's load() call above) rather than setting state
  // from an effect.
  const paidViaPoll = !!paidInvoiceId && !!data?.invoices.some((i) => i.id === paidInvoiceId && i.status === "paid");
  const periodState: PeriodState = paidViaPoll ? "paid" : rawPeriodState;

  // ready: load the preview invoice's exact lines from Stripe.
  useEffect(() => {
    if (periodState !== "ready") return;
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/w/${workspaceId}/invoice-preview`);
      const d = await res.json();
      if (cancelled) return;
      if (res.ok) setPreview(d);
      else setPayError(d.error || "Could not load the invoice preview.");
    })();
    return () => {
      cancelled = true;
    };
  }, [periodState, workspaceId]);

  async function pay() {
    setPeriodState("paying");
    setPayError(null);
    try {
      const res = await fetch(`/api/w/${workspaceId}/close-period`, { method: "POST" });
      const d = await res.json();
      if (!res.ok) {
        setPayError(d.error || "Could not start the payment.");
        setPeriodState("ready");
        return;
      }
      if (d.invoiceId) setPaidInvoiceId(d.invoiceId);
      if (d.paid) setPeriodState("paid");
      await load();
    } catch {
      setPayError("Could not reach the server.");
      setPeriodState("ready");
    }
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

      <div
        className="flex flex-col gap-3 rounded-lg border p-5"
        style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-bg-surface)" }}
      >
        <h2 className="text-sm font-medium" style={{ color: "var(--matra-text-secondary)" }}>
          Billing period
        </h2>

        {periodState === "waiting" ? (
          <>
            <p className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
              Waiting for Stripe to register this period&apos;s usage... ({Math.floor(elapsedMs / 1000)}s elapsed)
            </p>
            {usageError ? (
              <p className="text-sm" style={{ color: "var(--matra-danger)" }}>{usageError}</p>
            ) : null}
          </>
        ) : null}

        {periodState === "ready" || periodState === "paying" ? (
          <>
            {preview ? (
              <>
                <ul className="flex flex-col gap-1 text-xs" style={{ color: "var(--matra-text-secondary)" }}>
                  {preview.lines.map((line, i) => (
                    <li key={i} className="flex justify-between">
                      <span>{line.description}</span>
                      <span className="font-mono">{formatUsd(line.amount)}</span>
                    </li>
                  ))}
                </ul>
                <p className="flex justify-between text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>
                  <span>Total due</span>
                  <span className="font-mono">{formatUsd(preview.total)}</span>
                </p>
              </>
            ) : (
              <p className="text-sm" style={{ color: "var(--matra-text-muted)" }}>Loading invoice preview...</p>
            )}
            {payError ? <p className="text-sm" style={{ color: "var(--matra-danger)" }}>{payError}</p> : null}
            <button
              type="button"
              onClick={pay}
              disabled={periodState === "paying" || !preview}
              className="rounded-lg px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--matra-accent)" }}
            >
              {periodState === "paying" ? "Paying..." : "Pay"}
            </button>
          </>
        ) : null}

        {periodState === "paid" ? (
          <p className="text-sm font-medium" style={{ color: "var(--matra-accent)" }}>
            Paid.
          </p>
        ) : null}
      </div>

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
            Received from Stripe · {t.type}
          </div>
        ))}
      </div>
    </div>
  );
}

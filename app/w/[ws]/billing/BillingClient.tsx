"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatUsd } from "@/lib/pricing";

interface BillingData {
  priorUnits: number;
  liveSpendCents: number;
  creditsCents: number;
  disputedCount: number;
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

const STEP_LABELS = ["Run finished", "Usage sent to Stripe", "Stripe counted it", "Invoice created", "Paid"] as const;

export function BillingClient({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const [data, setData] = useState<BillingData | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [rawPeriodState, setPeriodState] = useState<PeriodState>("waiting");
  const [preview, setPreview] = useState<{ total: number; lines: PreviewLine[] } | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [paidInvoiceId, setPaidInvoiceId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<{ id: string; type: string; at: string }[]>([]);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [countedSeconds, setCountedSeconds] = useState<number | null>(null);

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
        setCountedSeconds((prev) => prev ?? Math.round((d.elapsedMs ?? 0) / 1000));
        setPeriodState((prev) => (prev === "waiting" ? "ready" : prev));
      }
    }, 3000);

    const eventPoll = setInterval(async () => {
      const res = await fetch(`/api/w/${workspaceId}/events`);
      const d = await res.json();
      if (cancelled || !d.events?.length) return;
      const now = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      setToasts((prev) => [...prev, ...d.events.map((e: { id: string; type: string }) => ({ ...e, at: now }))]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => !d.events.some((e: { id: string }) => e.id === t.id))), 5000);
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

  if (!data) {
    return (
      <div className="px-6 py-12 text-sm sm:px-10" style={{ color: "var(--matra-text-secondary)" }}>
        Loading...
      </div>
    );
  }

  const checksThisRun = Object.values(data.usageByLanguage).reduce((a, b) => a + b, 0);
  const currentInvoice = data.invoices[0] ?? null;
  const stepIndex = periodState === "waiting" ? 2 : periodState === "ready" || periodState === "paying" ? 4 : 5;
  const runSummary = `${checksThisRun} checks, ${formatUsd(data.liveSpendCents)}, under your ${formatUsd(data.liveSpendCents + data.capRemainingCents)} cap`;

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between border-b px-6 py-6 sm:px-10" style={{ borderColor: "var(--matra-border-default)" }}>
        <h1 className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          Billing
        </h1>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-lg px-5 py-2.5 text-sm font-semibold"
            style={{ background: "var(--matra-border-default)", color: "var(--matra-text-primary)" }}
          >
            Back to report
          </button>
          {currentInvoice?.hostedInvoiceUrl ? (
            <a
              href={currentInvoice.hostedInvoiceUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white"
              style={{ background: "var(--matra-accent)" }}
            >
              Open in Stripe
            </a>
          ) : null}
        </div>
      </div>

      <div
        className="border-b px-6 py-3 text-sm sm:px-10"
        style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-accent-subtle)", color: "var(--matra-accent)" }}
      >
        Stripe test mode. Pay with card 4242 4242 4242 4242. No real money moves.
      </div>

      <div className="flex gap-10 border-b px-6 py-6 sm:px-10" style={{ borderColor: "var(--matra-border-default)" }}>
        <div>
          <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{data.priorUnits}</p>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>checks this month</p>
        </div>
        <div>
          <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{checksThisRun}</p>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>from this run</p>
        </div>
        <div>
          <p className="text-2xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>{data.disputedCount}</p>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>refunded check{data.disputedCount === 1 ? "" : "s"}</p>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-0 lg:grid-cols-2">
        <div className="flex flex-col gap-4 border-b px-6 py-8 sm:px-10 lg:border-b-0 lg:border-r" style={{ borderColor: "var(--matra-border-default)" }}>
          <div
            className="flex items-center justify-between rounded-t-lg border border-b-0 px-5 py-4"
            style={{ borderColor: "var(--matra-border-default)" }}
          >
            <span className="text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>
              Invoice · Pocketwise · {new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </span>
            <span
              className="rounded-full px-2.5 py-1 text-xs font-medium"
              style={{
                background: periodState === "paid" ? "var(--matra-success-bg)" : periodState === "waiting" ? "var(--matra-bg-subtle)" : "var(--matra-accent-subtle)",
                color: periodState === "paid" ? "var(--matra-success)" : periodState === "waiting" ? "var(--matra-text-secondary)" : "var(--matra-accent)",
              }}
            >
              {periodState === "waiting" ? "Waiting for Stripe" : periodState === "paid" ? "Paid" : "Ready to pay"}
            </span>
          </div>
          <div className="flex min-h-[180px] flex-col justify-center gap-3 rounded-b-lg border border-t-0 px-5 py-6" style={{ borderColor: "var(--matra-border-default)" }}>
            {periodState === "waiting" ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <div
                  className="h-6 w-6 animate-spin rounded-full border-2 border-t-transparent"
                  style={{ borderColor: "var(--matra-accent)", borderTopColor: "transparent" }}
                />
                <p className="text-sm font-semibold" style={{ color: "var(--matra-text-primary)" }}>Stripe is counting your usage</p>
                <p className="text-xs" style={{ color: "var(--matra-text-secondary)" }}>
                  The invoice appears here once Stripe has the real numbers. We don&apos;t show an estimate in its place.
                </p>
                {usageError ? <p className="text-xs" style={{ color: "var(--matra-danger)" }}>{usageError}</p> : null}
              </div>
            ) : preview || periodState === "paid" ? (
              <>
                <ul className="flex flex-col gap-1 text-sm">
                  {(preview?.lines ?? currentInvoice?.lines ?? []).map((line, i) => (
                    <li key={i} className="flex justify-between border-b py-2" style={{ borderColor: "var(--matra-border-default)" }}>
                      <span style={{ color: "var(--matra-text-secondary)" }}>{line.description}</span>
                      <span className="font-mono" style={{ color: "var(--matra-text-primary)" }}>{formatUsd(line.amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex justify-between pt-1 text-sm font-semibold">
                  <span style={{ color: "var(--matra-text-primary)" }}>Total</span>
                  <span className="font-mono" style={{ color: "var(--matra-text-primary)" }}>
                    {formatUsd(preview?.total ?? currentInvoice?.total ?? 0)}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-sm" style={{ color: "var(--matra-text-muted)" }}>Loading invoice preview...</p>
            )}
          </div>
          <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>
            Two price tiers show as two lines because that is how Stripe bills them.
          </p>
        </div>

        <div className="flex flex-col gap-4 px-6 py-8 sm:px-10">
          <h2 className="text-lg font-semibold" style={{ color: "var(--matra-text-primary)" }}>
            {periodState === "waiting" ? "Sending usage to Stripe" : periodState === "paid" ? "Paid" : "Ready to pay"}
          </h2>
          <div className="flex flex-col gap-4">
            {STEP_LABELS.map((label, i) => {
              const done = i < stepIndex;
              const current = i === stepIndex;
              return (
                <div key={label} className="flex items-start gap-3">
                  <div
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                    style={{
                      borderColor: done ? "var(--matra-success)" : "var(--matra-border-default)",
                      background: done ? "var(--matra-success)" : "transparent",
                    }}
                  >
                    {done ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M5 13l4 4L19 7" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-sm font-medium" style={{ color: done || current ? "var(--matra-text-primary)" : "var(--matra-text-muted)" }}>
                      {label}
                    </p>
                    <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>
                      {label === "Run finished" ? runSummary : null}
                      {label === "Usage sent to Stripe" ? `One meter event for ${checksThisRun} checks` : null}
                      {label === "Stripe counted it" &&
                        (periodState === "waiting"
                          ? `Usually 60-90 seconds · ${Math.floor(elapsedMs / 1000)}s so far`
                          : countedSeconds !== null
                            ? `Took ${countedSeconds} seconds`
                            : null)}
                      {label === "Invoice created" &&
                        (periodState === "waiting" ? "Waiting" : `${data.disputedCount > 0 ? "Two tiers and one credit" : "Ready"}`)}
                      {label === "Paid" && (periodState === "paid" ? "Confirmed by Stripe" : "Waiting for you")}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {periodState === "ready" || periodState === "paying" ? (
            <>
              {payError ? <p className="text-sm" style={{ color: "var(--matra-danger)" }}>{payError}</p> : null}
              <button
                type="button"
                onClick={pay}
                disabled={periodState === "paying" || !preview}
                className="rounded-lg px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
                style={{ background: "var(--matra-accent)" }}
              >
                {periodState === "paying" ? "Paying..." : `Pay ${preview ? formatUsd(preview.total) : ""}`}
              </button>
              <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>
                Charged in US dollars. Stripe settles it in rupees in the seller&apos;s account.
              </p>
            </>
          ) : null}

          {periodState === "waiting" ? (
            <p className="text-xs" style={{ color: "var(--matra-text-muted)" }}>This step is Stripe&apos;s, not ours. Meter events take about a minute to count.</p>
          ) : null}
        </div>
      </div>

      <div className="fixed bottom-4 right-4 flex flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className="flex items-center gap-2 rounded-lg px-4 py-2 text-xs text-white shadow-lg" style={{ background: "var(--matra-text-primary)" }}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--matra-success)" }} />
            Received from Stripe · {t.type} · {t.at}
          </div>
        ))}
      </div>
    </div>
  );
}

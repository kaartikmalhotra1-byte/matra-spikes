"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function ActivationPoll({ workspaceId, runId }: { workspaceId: string; runId: string }) {
  const router = useRouter();
  const [networkIssue, setNetworkIssue] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/w/${workspaceId}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.workspace?.status === "active") {
          router.replace(`/w/${workspaceId}/runs/${runId}`);
          return;
        }
        if (data.workspace?.activationError) {
          setActivationError(data.workspace.activationError);
          return; // stop polling — this will never activate on its own
        }
        setNetworkIssue(false);
      } catch {
        if (!cancelled) setNetworkIssue(true);
      }
      if (!cancelled) setTimeout(tick, 2000);
    };
    tick();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, runId, router]);

  if (activationError) {
    return (
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm font-medium" style={{ color: "var(--matra-danger)" }}>
          Stripe could not activate this workspace: {activationError}
        </p>
        <Link href="/" className="text-sm underline" style={{ color: "var(--matra-accent)" }}>
          Start over with a new workspace
        </Link>
      </div>
    );
  }

  return (
    <p className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
      {networkIssue
        ? "Having trouble reaching the server. Retrying..."
        : "Waiting for Stripe's webhook to confirm the card and start the subscription."}
    </p>
  );
}

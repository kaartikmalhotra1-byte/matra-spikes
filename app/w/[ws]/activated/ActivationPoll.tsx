"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function ActivationPoll({ workspaceId, runId }: { workspaceId: string; runId: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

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
      } catch {
        if (!cancelled) setFailed(true);
      }
      if (!cancelled) setTimeout(tick, 2000);
    };
    tick();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, runId, router]);

  return (
    <p className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
      {failed ? "Having trouble reaching Stripe. Retrying..." : "Waiting for Stripe's webhook to confirm the card and start the subscription."}
    </p>
  );
}

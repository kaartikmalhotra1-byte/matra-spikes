"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./tokens.module.css";

export function TrySampleButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/demo/start", { method: "POST" });
      const body = await res.json();
      if (!res.ok || !body.workspaceId) {
        setError(body.error || "Could not start a demo workspace.");
        setLoading(false);
        return;
      }
      router.push(`/w/${body.workspaceId}/quote`);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2 sm:items-start">
      <button
        type="button"
        onClick={start}
        disabled={loading}
        className={`${styles.buttonLabel} ${styles.btnPrimary} inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-lg px-8 text-center disabled:opacity-60 sm:w-auto`}
      >
        {loading ? "Starting..." : "Try with the Pocketwise sample"}
      </button>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

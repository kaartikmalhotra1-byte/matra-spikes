"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./tokens.module.css";

export function TrySampleButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    try {
      const res = await fetch("/api/demo/start", { method: "POST" });
      const { workspaceId } = await res.json();
      router.push(`/w/${workspaceId}/quote`);
    } catch {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={start}
      disabled={loading}
      className={`${styles.buttonLabel} ${styles.btnPrimary} inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-lg px-8 text-center disabled:opacity-60 sm:w-auto`}
    >
      {loading ? "Starting..." : "Try with the Pocketwise sample"}
    </button>
  );
}

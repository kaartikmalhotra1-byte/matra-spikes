import { notFound } from "next/navigation";
import { TestModeBanner } from "@/components/landing/TestModeBanner";
import { db } from "@/lib/db";
import { RunClient } from "./RunClient";

export default async function RunPage({ params }: { params: Promise<{ ws: string; run: string }> }) {
  const { ws, run: runId } = await params;
  const run = db.runs.get(runId);
  const workspace = db.workspaces.get(ws);
  if (!run || !workspace) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <TestModeBanner />
      <RunClient
        runId={run.id}
        workspaceId={workspace.id}
        screens={run.screens}
        languages={run.languages}
        capCents={run.capCents}
      />
    </div>
  );
}

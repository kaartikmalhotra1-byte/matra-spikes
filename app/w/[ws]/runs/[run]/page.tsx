import { notFound } from "next/navigation";
import { TestModeBanner } from "@/components/landing/TestModeBanner";
import { AppHeader } from "@/components/app/AppHeader";
import { db } from "@/lib/db";
import { RunClient } from "./RunClient";

export default async function RunPage({ params }: { params: Promise<{ ws: string; run: string }> }) {
  const { ws, run: runId } = await params;
  const [run, workspace] = await Promise.all([db.runs.get(runId), db.workspaces.get(ws)]);
  if (!run || !workspace) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <TestModeBanner />
      <RunClient
        runId={run.id}
        workspaceId={workspace.id}
        screens={run.screens}
        languages={run.languages}
        capCents={run.capCents}
        priorUnits={workspace.priorUnits}
      />
    </div>
  );
}

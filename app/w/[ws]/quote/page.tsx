import { notFound } from "next/navigation";
import { TestModeBanner } from "@/components/landing/TestModeBanner";
import { AppHeader } from "@/components/app/AppHeader";
import { db } from "@/lib/db";
import { QuoteForm } from "./QuoteForm";

export default async function QuotePage({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const workspace = await db.workspaces.get(ws);
  if (!workspace) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <TestModeBanner />
      <QuoteForm workspaceId={workspace.id} priorUnits={workspace.priorUnits} />
    </div>
  );
}

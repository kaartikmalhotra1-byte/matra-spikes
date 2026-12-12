import { notFound } from "next/navigation";
import { TestModeBanner } from "@/components/landing/TestModeBanner";
import { AppHeader } from "@/components/app/AppHeader";
import { db } from "@/lib/db";
import { BillingClient } from "./BillingClient";

export default async function BillingPage({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const workspace = await db.workspaces.get(ws);
  if (!workspace) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <TestModeBanner />
      <BillingClient workspaceId={workspace.id} />
    </div>
  );
}

import { TestModeBanner } from "@/components/landing/TestModeBanner";
import { AppHeader } from "@/components/app/AppHeader";
import { ActivationPoll } from "./ActivationPoll";

export default async function ActivatedPage({
  params,
  searchParams,
}: {
  params: Promise<{ ws: string }>;
  searchParams: Promise<{ runId?: string }>;
}) {
  const { ws } = await params;
  const { runId } = await searchParams;

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <TestModeBanner />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <div
          className="h-10 w-10 animate-spin rounded-full border-4 border-t-transparent"
          style={{ borderColor: "var(--matra-accent)", borderTopColor: "transparent" }}
        />
        <h1 className="text-xl font-semibold" style={{ color: "var(--matra-text-primary)" }}>
          Connecting to Stripe
        </h1>
        {runId ? (
          <ActivationPoll workspaceId={ws} runId={runId} />
        ) : (
          <p className="text-sm" style={{ color: "var(--matra-text-secondary)" }}>
            Missing run id — go back to the quote.
          </p>
        )}
      </div>
    </div>
  );
}

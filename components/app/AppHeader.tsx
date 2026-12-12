import Link from "next/link";

// Shared top bar for every workspace page (quote, run, billing, activated),
// matching the "matra" wordmark + workspace indicator on every frame of the
// Figma user-flow file. Static — there's no real account switcher behind
// it, just the one demo workspace every visitor gets.
export function AppHeader() {
  return (
    <header
      className="flex w-full items-center justify-between border-b px-6 py-5 sm:px-10"
      style={{ borderColor: "var(--matra-border-default)", background: "var(--matra-bg-canvas)" }}
    >
      <Link
        href="/"
        className="text-2xl font-semibold"
        style={{ color: "var(--matra-text-primary)", fontFamily: "var(--matra-font-latin)" }}
      >
        matra
      </Link>
      <div
        className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
        style={{ borderColor: "var(--matra-border-default)", color: "var(--matra-text-secondary)" }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
          <path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8" stroke="currentColor" strokeWidth="2" />
        </svg>
        <span>Demo workspace</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </header>
  );
}

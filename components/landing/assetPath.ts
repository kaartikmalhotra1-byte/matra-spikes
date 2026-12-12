// GitHub Pages serves this repo at /matra-spikes/, not at the domain root.
// NEXT_PUBLIC_BASE_PATH is set to that prefix only by the GitHub Pages
// build (see next.config.ts); everywhere else it's unset, so this is a
// no-op on Vercel and in local dev.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function assetPath(path: string): string {
  return `${basePath}${path}`;
}

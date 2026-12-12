import type { NextConfig } from "next";

// GITHUB_PAGES is only set by .github/workflows/gh-pages.yml. It is never
// set for local dev, `npm run build` on Vercel, or any other CI job, so
// this branch has zero effect outside that one workflow. GitHub Pages
// can only serve static files — it can't run the API routes the
// Stripe-loop work in this repo needs — so a static `output: "export"`
// build must stay opt-in, never the default for this config.
const isGithubPagesBuild = process.env.GITHUB_PAGES === "true";
const basePath = isGithubPagesBuild ? "/matra-spikes" : undefined;

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isGithubPagesBuild && {
    output: "export",
    basePath,
    images: { unoptimized: true },
  }),
};

export default nextConfig;

import type { NextConfig } from "next";

const dataIncludes = [
  "./data/store.json",
  "./data/outlooks.json",
  "./data/weekly-briefing.json",
];

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Ensure the macro store ships with serverless functions on Vercel.
  // Without this, readStore() fails at runtime and the homepage returns 500.
  outputFileTracingIncludes: {
    "/*": dataIncludes,
    "/indicator/*": dataIncludes,
    "/api/*": dataIncludes,
  },
};

export default nextConfig;

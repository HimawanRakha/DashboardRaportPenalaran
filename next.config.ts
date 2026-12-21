import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["@react-pdf/renderer"],
  // font dibaca dari disk saat membuat PDF → ikutkan ke fungsi serverless di Vercel
  outputFileTracingIncludes: {
    "/api/raport": ["./public/fonts/**"],
    "/api/send": ["./public/fonts/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

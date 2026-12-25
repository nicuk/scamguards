// Next 14 reads next.config.js or .mjs only. These rules sat in a
// next.config.ts that was never loaded until 25 Dec 2026, so none of them ran;
// lib/__tests__/next-config.test.ts fails if that file comes back.

// Links that open the report form with a detail filled in (lib/report-prefill.ts,
// lib/report-invite.ts). Each is the same empty form to a search engine, so only
// the plain /submit is indexed.
const SUBMIT_PREFILL_PARAMS = ["type", "value", "from"];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.scamguards.app" }],
        destination: "https://scamguards.app/:path*",
        permanent: true,
      },
      // A card group link with its number lost (lib/card-groups.ts)
      { source: "/kad", destination: "/submit", permanent: false },
      // Merged posts: old address -> the post that took over its content
      {
        source: "/blog/whatsapp-scammer-malaysia-how-to-check",
        destination: "/blog/what-to-do-if-scammed-whatsapp-malaysia",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/.well-known/llms.txt", destination: "/llms.txt" },
      { source: "/.well-known/ai.txt", destination: "/ai.txt" },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      ...SUBMIT_PREFILL_PARAMS.map((key) => ({
        source: "/submit",
        has: [{ type: "query", key }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, follow" }],
      })),
      {
        source: "/llm.txt",
        headers: [
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      {
        source: "/llms.txt",
        headers: [
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      {
        source: "/ai.txt",
        headers: [
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
    ];
  },
};

export default nextConfig;

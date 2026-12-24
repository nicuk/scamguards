import { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo-config";

const PRIVATE_PATHS = ["/api/", "/admin/", "/results/"];

/**
 * AI crawlers named so the welcome is explicit. A crawler that finds a group
 * with its own name ignores the "*" group, so the private paths are repeated.
 * robots.txt only asks: Vercel's firewall "AI Bots" rule can still block them.
 */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Amazonbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

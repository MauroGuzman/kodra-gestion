import { env } from "@/lib/env";

/** robots.txt del dominio público (el administrativo bloquea todo). */
export function GET() {
  return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${env.publicSiteUrl}/sitemap.xml\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

import { env } from "@/lib/env";

export function GET() {
  const rutas = ["", "/quienes-somos", "/servicios", "/portfolio", "/clientes", "/contacto"];
  const hoy = new Date().toISOString().slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rutas.map((r) => `  <url><loc>${env.publicSiteUrl}${r}</loc><lastmod>${hoy}</lastmod></url>`).join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

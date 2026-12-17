/**
 * Logos e imágenes (RF-CLI-01, RF-PRO-10, RF-SEG-05). Se guardan en Postgres para
 * quedar incluidos en las copias de seguridad.
 */
import { prisma, type Tx } from "@/lib/db";
import { sha256 } from "@/lib/cripto";
import { fetchSeguro } from "@/lib/red";
import { ErrorNegocio } from "@/lib/acciones";

const MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/x-icon", "image/vnd.microsoft.icon"]);
const MAX = 1_500_000;

function detectarMime(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.slice(0, 3).toString() === "GIF") return "image/gif";
  if (buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0) return "image/x-icon";
  return null;
}

export async function guardarAsset(datos: Buffer, nombre: string, userId: string | null, tx: Tx = prisma) {
  if (datos.length === 0) throw new ErrorNegocio("El archivo está vacío.");
  if (datos.length > MAX) throw new ErrorNegocio("La imagen supera 1,5 MB.");
  const mime = detectarMime(datos);
  if (!mime || !MIMES.has(mime)) throw new ErrorNegocio("Formato no soportado. Usá PNG, JPG, WEBP, GIF o ICO.");
  return tx.asset.create({ data: { nombre: nombre.slice(0, 200), mime, tamano: datos.length, sha256: sha256(datos), datos: new Uint8Array(datos), creadoPorId: userId } });
}

export async function assetDesdeArchivo(f: FormDataEntryValue | null, userId: string | null) {
  if (!f || typeof f === "string" || f.size === 0) return null;
  return guardarAsset(Buffer.from(await f.arrayBuffer()), f.name, userId);
}

/** Extrae el ícono del sitio en producción: <link rel=icon|apple-touch-icon> o /favicon.ico */
export async function extraerFavicon(urlSitio: string, userId: string | null) {
  const candidatos: string[] = [];
  try {
    const page = await fetchSeguro(urlSitio, { timeoutMs: 8000, maxBytes: 600_000 });
    const html = page.body.toString("utf8");
    const re = /<link\b[^>]*>/gi;
    const links = html.match(re) ?? [];
    const scored: Array<{ href: string; score: number }> = [];
    for (const l of links) {
      const rel = /rel\s*=\s*["']([^"']+)["']/i.exec(l)?.[1]?.toLowerCase() ?? "";
      const href = /href\s*=\s*["']([^"']+)["']/i.exec(l)?.[1];
      if (!href || !rel.includes("icon")) continue;
      const size = Number(/sizes\s*=\s*["'](\d+)x\d+["']/i.exec(l)?.[1] ?? 0);
      const svg = /\.svg(\?|$)/i.test(href) || /image\/svg/i.test(l);
      if (svg) continue;
      scored.push({ href: new URL(href, page.url).toString(), score: (rel.includes("apple-touch") ? 180 : 0) + size });
    }
    scored.sort((a, b) => b.score - a.score);
    candidatos.push(...scored.map((s) => s.href));
    candidatos.push(new URL("/favicon.ico", page.url).toString());
  } catch {
    candidatos.push(new URL("/favicon.ico", urlSitio).toString());
  }
  for (const c of candidatos) {
    try {
      const r = await fetchSeguro(c, { timeoutMs: 8000, maxBytes: MAX });
      if (!r.ok) continue;
      if (!detectarMime(r.body)) continue;
      return await guardarAsset(r.body, `favicon-${new URL(c).hostname}`, userId);
    } catch {
      continue;
    }
  }
  throw new ErrorNegocio("No se pudo obtener el ícono del sitio. Subí el logo manualmente.");
}

/** ¿El asset está vinculado a contenido publicado en el sitio público? (RF-SEG-05) */
export async function assetPublicado(id: string): Promise<boolean> {
  const [c, p, m] = await Promise.all([
    prisma.cliente.count({ where: { logoId: id, publicable: true } }),
    prisma.proyecto.count({ where: { logoId: id, publicable: true } }),
    prisma.miembroEquipo.count({ where: { fotoId: id, publicado: true } }),
  ]);
  return c + p + m > 0;
}

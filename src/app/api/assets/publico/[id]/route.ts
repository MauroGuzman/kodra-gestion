import { prisma } from "@/lib/db";
import { assetPublicado } from "@/modules/assets/servicio";

/** Activos públicos: sólo si están vinculados a contenido publicado (RF-SEG-05). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await assetPublicado(id))) return new Response("No encontrado", { status: 404 });
  const a = await prisma.asset.findUnique({ where: { id } });
  if (!a) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(a.datos), {
    headers: {
      "Content-Type": a.mime,
      "Cache-Control": "public, max-age=3600",
      ETag: `"${a.sha256}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

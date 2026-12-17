import { prisma } from "@/lib/db";
import { leerSesion } from "@/lib/auth/sesion";

/** Activos privados: sólo usuarios del panel, o clientes para logos de su propia empresa. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const panel = await leerSesion("PANEL");
  let permitido = !!panel && !panel.pendiente2fa;
  if (!permitido) {
    const portal = await leerSesion("PORTAL");
    if (portal?.usuario.clienteId && !portal.pendiente2fa) {
      const cid = portal.usuario.clienteId;
      const n = await prisma.asset.count({
        where: { id, OR: [{ clientes: { some: { id: cid } } }, { proyectos: { some: { clienteId: cid } } }] },
      });
      permitido = n > 0;
    }
  }
  if (!permitido) return new Response("No autorizado", { status: 401 });
  const a = await prisma.asset.findUnique({ where: { id } });
  if (!a) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(a.datos), {
    headers: {
      "Content-Type": a.mime,
      "Cache-Control": "private, max-age=86400",
      ETag: `"${a.sha256}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

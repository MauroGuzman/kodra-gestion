import { prisma } from "@/lib/db";
import { leerSesion } from "@/lib/auth/sesion";
import { generarPdfDocumento } from "@/modules/cobros/pdf";

/** PDF de recibo/comprobante: socios, o el cliente dueño de los cobros del documento. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const panel = await leerSesion("PANEL");
  let ok = !!panel && !panel.pendiente2fa && panel.usuario.rol === "SOCIO";
  if (!ok) {
    const portal = await leerSesion("PORTAL");
    if (portal?.usuario.clienteId && !portal.pendiente2fa) {
      const doc = await prisma.documento.findUnique({ where: { id }, include: { cobros: { include: { cobro: { include: { proyecto: { select: { clienteId: true } } } } } } } });
      ok = !!doc && doc.cobros.length > 0 && doc.cobros.every((c) => c.cobro.proyecto.clienteId === portal.usuario.clienteId);
    }
  }
  if (!ok) return new Response("No autorizado", { status: 401 });
  const r = await generarPdfDocumento(id);
  if (!r) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(r.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${r.nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

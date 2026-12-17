/**
 * Presupuestos de cambios (RF-CAM): pedido → presupuestado → aprobado/rechazado → entregado.
 * Al aprobarse (desde el panel o el portal) se crea automáticamente el cobro.
 */
import type { Moneda, OrigenCambio } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auditar, bitacora, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { formatMonto } from "@/lib/dinero";
import { hoy, sumarDias } from "@/lib/fechas";
import { crearCobro } from "@/modules/cobros/servicio";
import { emailsSocios, enviarEmail, escapeHtml, plantillaHtml } from "@/lib/email";
import { env } from "@/lib/env";

export async function crearPedido(d: { proyectoId: string; titulo: string; descripcion: string }, origen: OrigenCambio, actor: Actor) {
  const p = await prisma.pedidoCambio.create({ data: { ...d, origen, solicitadoPorId: actor.id } });
  await bitacora(d.proyectoId, "PRESUPUESTO", `Pedido de cambio ${origen === "PORTAL" ? "solicitado por el cliente desde el portal" : "cargado"}: "${d.titulo}"`, actor, { cambioId: p.id });
  await auditar(actor, "cambio.crear", "PedidoCambio", p.id, { origen, titulo: d.titulo }, { proyectoId: d.proyectoId });
  if (origen === "PORTAL") {
    const proy = await prisma.proyecto.findUnique({ where: { id: d.proyectoId }, include: { cliente: true } });
    await enviarEmail(
      await emailsSocios(),
      `Nuevo pedido desde el portal: ${d.titulo}`,
      plantillaHtml("Nuevo pedido de funcionalidad", `<b>${escapeHtml(proy?.cliente.nombre ?? "")}</b> pidió en <b>${escapeHtml(proy?.nombre ?? "")}</b>:<br/><br/><b>${escapeHtml(d.titulo)}</b><br/>${escapeHtml(d.descripcion).replace(/\n/g, "<br/>")}<br/><br/><a style="color:#1CE09A" href="${env.appUrl}/cambios">Ver en el panel</a>`),
      "cambio.portal"
    );
  }
  return p;
}

export async function presupuestar(id: string, d: { monto: string; moneda: Moneda; plazoDias: number; vencimientoCobroDias: number }, actor: Actor) {
  const c = await prisma.pedidoCambio.findUniqueOrThrow({ where: { id } });
  if (!["PEDIDO", "PRESUPUESTADO", "RECHAZADO"].includes(c.estado)) throw new ErrorNegocio("Sólo se pueden presupuestar pedidos que no fueron aprobados ni entregados.");
  await prisma.pedidoCambio.update({
    where: { id },
    data: { ...d, estado: "PRESUPUESTADO", presupuestadoAt: new Date(), presupuestadoPorId: actor.id, respondidoAt: null, respondidoPorId: null, respuestaNota: null },
  });
  await bitacora(c.proyectoId, "PRESUPUESTO", `Presupuesto "${c.titulo}": ${formatMonto(d.monto, d.moneda)}, plazo estimado ${d.plazoDias} día(s)`, actor, { cambioId: id });
  await auditar(actor, "cambio.presupuestar", "PedidoCambio", id, d, { proyectoId: c.proyectoId });
}

/** Aprobación o rechazo (panel o portal) — RF-CAM-03/04. */
export async function responder(id: string, aprobar: boolean, nota: string | undefined, actor: Actor, restringirClienteId?: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "PedidoCambio" WHERE id = ${id} FOR UPDATE`;
    const c = await tx.pedidoCambio.findUniqueOrThrow({ where: { id }, include: { proyecto: true } });
    if (restringirClienteId && c.proyecto.clienteId !== restringirClienteId) throw new ErrorNegocio("Presupuesto no encontrado.");
    if (c.estado !== "PRESUPUESTADO" || !c.monto || !c.moneda) throw new ErrorNegocio("El presupuesto no está pendiente de respuesta.");
    let cobroId: string | null = null;
    if (aprobar) {
      const cobro = await crearCobro(
        {
          proyectoId: c.proyectoId,
          tipo: "FUNCIONALIDAD_EXTRA",
          descripcion: `Funcionalidad: ${c.titulo}`,
          monto: c.monto.toString(),
          moneda: c.moneda,
          fechaVencimiento: sumarDias(hoy(), c.vencimientoCobroDias),
          claveUnica: `CAM:${c.id}`,
        },
        actor,
        tx
      );
      cobroId = cobro.id;
    }
    await tx.pedidoCambio.update({
      where: { id },
      data: { estado: aprobar ? "APROBADO" : "RECHAZADO", respondidoAt: new Date(), respondidoPorId: actor.id, respuestaNota: nota ?? null, cobroId },
    });
    await bitacora(
      c.proyectoId,
      "PRESUPUESTO",
      `Presupuesto "${c.titulo}" ${aprobar ? "APROBADO" : "RECHAZADO"} por ${actor.nombre}${actor.tipo === "SSO" || restringirClienteId ? " (cliente, desde el portal)" : ""}${aprobar ? " · se generó el cobro automáticamente" : ""}${nota ? ` · nota: ${nota}` : ""}`,
      actor,
      { cambioId: id, cobroId },
      tx
    );
    await auditar(actor, aprobar ? "cambio.aprobar" : "cambio.rechazar", "PedidoCambio", id, { nota, cobroId }, { proyectoId: c.proyectoId, tx });
    return { cobroId };
  });
}

export async function marcarEntregado(id: string, actor: Actor) {
  const c = await prisma.pedidoCambio.findUniqueOrThrow({ where: { id } });
  if (c.estado !== "APROBADO") throw new ErrorNegocio("Sólo se pueden entregar cambios aprobados.");
  await prisma.pedidoCambio.update({ where: { id }, data: { estado: "ENTREGADO", entregadoAt: new Date() } });
  await bitacora(c.proyectoId, "PRESUPUESTO", `Cambio entregado: "${c.titulo}"`, actor, { cambioId: id });
  await auditar(actor, "cambio.entregar", "PedidoCambio", id, undefined, { proyectoId: c.proyectoId });
}

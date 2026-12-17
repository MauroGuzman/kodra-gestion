/**
 * RF-PRO-05 · Indicador de salud del proyecto, calculado en el momento.
 *  ROJO: cobros vencidos impagos, sitio caído o renovación ya vencida.
 *  AMARILLO: renovación dentro de la ventana de alerta, certificado SSL por vencer
 *            o revisión de tarifa del plan pendiente.
 *  VERDE: sin observaciones.
 */
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { aDate, aISO, hoy, sumarDias, sumarMeses } from "@/lib/fechas";

export type Salud = { color: "verde" | "amarillo" | "rojo"; motivos: string[] };

export async function calcularSalud(ids: string[]): Promise<Map<string, Salud>> {
  const res = new Map<string, Salud>(ids.map((id) => [id, { color: "verde", motivos: [] }]));
  if (ids.length === 0) return res;
  const [alertas, planes, monitoreo] = await Promise.all([getConfig("alertas"), getConfig("planes"), getConfig("monitoreo")]);
  const h = hoy();
  const [vencidos, renovaciones, caidos, ssl, subs] = await Promise.all([
    prisma.cobro.groupBy({
      by: ["proyectoId"],
      where: { proyectoId: { in: ids }, estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { lt: aDate(h) } },
      _count: { _all: true },
    }),
    prisma.renovacion.findMany({
      where: { proyectoId: { in: ids }, activa: true, vencimiento: { lte: aDate(sumarDias(h, alertas.diasRenovacion)) } },
      select: { proyectoId: true, vencimiento: true, descripcion: true },
    }),
    prisma.monitor.findMany({ where: { proyectoId: { in: ids }, pausado: false, estado: "CAIDO" }, select: { proyectoId: true, nombre: true } }),
    prisma.monitor.findMany({
      where: { proyectoId: { in: ids }, pausado: false, sslVenceAt: { lte: new Date(Date.now() + monitoreo.diasAlertaSsl * 86400000) } },
      select: { proyectoId: true, sslVenceAt: true },
    }),
    prisma.suscripcion.findMany({ where: { proyectoId: { in: ids }, activa: true }, select: { proyectoId: true, ultimaRevision: true, revisarCadaMeses: true } }),
  ]);

  const marcar = (id: string, color: "amarillo" | "rojo", motivo: string) => {
    const s = res.get(id);
    if (!s) return;
    if (color === "rojo" || s.color === "verde") s.color = color;
    if (!s.motivos.includes(motivo)) s.motivos.push(motivo);
  };

  for (const v of vencidos) marcar(v.proyectoId, "rojo", v._count._all === 1 ? "1 cobro vencido" : `${v._count._all} cobros vencidos`);
  for (const m of caidos) marcar(m.proyectoId, "rojo", `Sitio caído (${m.nombre})`);
  for (const r of renovaciones) {
    const venc = aISO(r.vencimiento)!;
    if (venc < h) marcar(r.proyectoId, "rojo", `Renovación vencida: ${r.descripcion}`);
    else marcar(r.proyectoId, "amarillo", `Renovación próxima: ${r.descripcion}`);
  }
  for (const m of ssl) if (m.sslVenceAt) marcar(m.proyectoId, m.sslVenceAt.getTime() < Date.now() ? "rojo" : "amarillo", m.sslVenceAt.getTime() < Date.now() ? "Certificado SSL vencido" : "Certificado SSL por vencer");
  for (const s of subs) {
    if (sumarMeses(aISO(s.ultimaRevision)!, s.revisarCadaMeses ?? planes.revisarCadaMeses) <= h) marcar(s.proyectoId, "amarillo", "Revisión de tarifa pendiente");
  }
  return res;
}

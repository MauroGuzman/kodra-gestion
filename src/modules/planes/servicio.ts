/**
 * Planes de mantenimiento (RF-PLA): catálogo, suscripciones con tarifa propia y día
 * fijo de cobro, generación diaria de mensualidades sin duplicados e historial de tarifa.
 */
import type { Moneda } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { auditar, bitacora, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { aDate, aISO, hoy, moverPeriodo, nombrePeriodo, sumarDias, sumarMeses, type ISODate } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { crearCobro } from "@/modules/cobros/servicio";

export async function suscribir(d: { proyectoId: string; planId: string; tarifa: string; moneda: Moneda; diaCobro: number; fechaInicio: ISODate }, actor: Actor) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: d.planId } });
  if (!plan.activo) throw new ErrorNegocio("El plan está desactivado.");
  const s = await prisma.suscripcion.create({
    data: { ...d, fechaInicio: aDate(d.fechaInicio), ultimaRevision: aDate(d.fechaInicio) },
  });
  await bitacora(d.proyectoId, "PLAN", `Suscripto al plan "${plan.nombre}" por ${formatMonto(d.tarifa, d.moneda)} mensuales, cobro el día ${d.diaCobro}`, actor);
  await auditar(actor, "suscripcion.crear", "Suscripcion", s.id, d, { proyectoId: d.proyectoId });
  return s;
}

export async function actualizarTarifa(id: string, tarifa: string, vigenteDesde: ISODate, motivo: string | undefined, actor: Actor) {
  const s = await prisma.suscripcion.findUniqueOrThrow({ where: { id }, include: { plan: true } });
  await prisma.$transaction([
    prisma.historialTarifa.create({ data: { suscripcionId: id, tarifaAnterior: s.tarifa, tarifaNueva: tarifa, moneda: s.moneda, vigenteDesde: aDate(vigenteDesde), motivo, usuarioId: actor.id } }),
    prisma.suscripcion.update({ where: { id }, data: { tarifa, ultimaRevision: aDate(vigenteDesde) } }),
  ]);
  await bitacora(s.proyectoId, "PLAN", `Tarifa del plan "${s.plan.nombre}": ${formatMonto(s.tarifa, s.moneda)} → ${formatMonto(tarifa, s.moneda)} desde ${vigenteDesde}${motivo ? ` (${motivo})` : ""}`, actor);
  await auditar(actor, "suscripcion.tarifa", "Suscripcion", id, { de: s.tarifa.toString(), a: tarifa, vigenteDesde }, { proyectoId: s.proyectoId });
}

/** Marca la tarifa como revisada sin cambios (posterga la alerta N meses). */
export async function marcarRevisada(id: string, actor: Actor) {
  const s = await prisma.suscripcion.update({ where: { id }, data: { ultimaRevision: aDate(hoy()) } });
  await bitacora(s.proyectoId, "PLAN", "Tarifa del plan revisada sin cambios", actor);
}

export async function finalizarSuscripcion(id: string, fechaFin: ISODate, actor: Actor) {
  const s = await prisma.suscripcion.update({ where: { id }, data: { activa: false, fechaFin: aDate(fechaFin) }, include: { plan: true } });
  await bitacora(s.proyectoId, "PLAN", `Plan "${s.plan.nombre}" finalizado el ${fechaFin}`, actor);
  await auditar(actor, "suscripcion.finalizar", "Suscripcion", id, { fechaFin }, { proyectoId: s.proyectoId });
}

function vencimientoDe(periodo: string, dia: number): ISODate {
  const [y, m] = periodo.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${periodo}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

/**
 * Genera las mensualidades que vencen hasta hoy + N días de anticipación.
 * La claveUnica MENS:<suscripción>:<AAAA-MM> garantiza que no haya duplicados en el mes,
 * aunque el proceso corra varias veces o en paralelo con la acción manual.
 */
export async function generarMensualidades(actor: Actor, opts?: { proyectoId?: string; hoyISO?: ISODate }) {
  const cfg = await getConfig("planes");
  const base = opts?.hoyISO ?? hoy();
  const limite = sumarDias(base, cfg.diasAnticipacion);
  const subs = await prisma.suscripcion.findMany({
    where: { activa: true, ...(opts?.proyectoId ? { proyectoId: opts.proyectoId } : {}) },
    include: { plan: true },
  });
  const creados: string[] = [];
  for (const s of subs) {
    const inicio = aISO(s.fechaInicio)!;
    // como máximo 12 meses hacia atrás para evitar avalanchas al activar el sistema
    let periodo = [inicio.slice(0, 7), moverPeriodo(base.slice(0, 7), -12)].sort()[1];
    const fin = s.fechaFin ? aISO(s.fechaFin)! : null;
    for (let i = 0; i < 24; i++) {
      const venc = vencimientoDe(periodo, s.diaCobro);
      if (venc > limite) break;
      if (venc >= inicio && (!fin || venc <= fin)) {
        const clave = `MENS:${s.id}:${periodo}`;
        const existe = await prisma.cobro.findUnique({ where: { claveUnica: clave } });
        if (!existe) {
          try {
            const c = await crearCobro(
              {
                proyectoId: s.proyectoId,
                tipo: "MENSUALIDAD",
                descripcion: `Plan ${s.plan.nombre} · ${nombrePeriodo(periodo)}`,
                monto: s.tarifa.toString(),
                moneda: s.moneda,
                fechaVencimiento: venc,
                periodo,
                claveUnica: clave,
                suscripcionId: s.id,
              },
              actor
            );
            creados.push(c.id);
          } catch (e) {
            if (!(e instanceof Error && /Unique constraint/i.test(e.message))) throw e;
          }
        }
      }
      periodo = moverPeriodo(periodo, 1);
    }
  }
  return creados;
}

/** Suscripciones cuya tarifa debe revisarse (cada N meses configurables). */
export async function suscripcionesARevisar() {
  const cfg = await getConfig("planes");
  const subs = await prisma.suscripcion.findMany({ where: { activa: true }, include: { plan: true, proyecto: { select: { id: true, nombre: true } } } });
  const h = hoy();
  return subs
    .map((s) => ({ s, revisarEl: sumarMeses(aISO(s.ultimaRevision)!, s.revisarCadaMeses ?? cfg.revisarCadaMeses) }))
    .filter((x) => x.revisarEl <= h);
}

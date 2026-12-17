/**
 * Liquidación mensual entre los 3 socios (RF-SOC-02/03).
 *
 *   Neto distribuible = ingresos realizados del mes − gastos operativos realizados del mes
 *   Saldo del socio   = participación (neto × %)
 *                     + reintegros (gastos que pagó de su bolsillo)
 *                     − dinero del estudio que ya tiene en su poder (cobros/entradas en su cuenta)
 *                     − retiros del mes
 *                     + transferencias de compensación enviadas − recibidas
 *   Saldo > 0 → Kodra (caja u otros socios) le debe; saldo < 0 → debe transferir.
 *   Control: Σ saldos = saldo de la Caja Común del mes.
 */
import type { Moneda, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auditar, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { D, aLocal, dec, redondear, type Dec } from "@/lib/dinero";
import { aDate, filtroMes, type ISODate, type Periodo } from "@/lib/fechas";
import { exigirCotizacion } from "@/modules/cotizacion/servicio";
import { exigirPeriodoAbierto } from "./periodos";
import { lineasFinanzas } from "./servicio";

export type FilaSocio = {
  socioId: string;
  numero: number;
  nombre: string;
  color: string;
  porcentaje: Dec;
  participacion: Dec;
  reintegros: Dec;
  enPoder: Dec;
  retiros: Dec;
  transfEnviadas: Dec;
  transfRecibidas: Dec;
  saldo: Dec;
};

export async function calcularLiquidacion(periodo: Periodo) {
  const [socios, cuentas, lineas, movSocio, cierre] = await Promise.all([
    prisma.socio.findMany({ orderBy: { numero: "asc" } }),
    prisma.cuenta.findMany(),
    lineasFinanzas({ periodo }),
    prisma.movimientoSocio.findMany({ where: { periodo }, include: { cuenta: true }, orderBy: { fecha: "asc" } }),
    prisma.liquidacionMensual.findUnique({ where: { periodo } }),
  ]);
  const realizadas = lineas.filter((l) => l.estado === "REALIZADO");
  const ingresos = realizadas.filter((l) => l.tipo === "ENTRADA").reduce((a, l) => a.add(l.montoLocal), new D(0));
  const gastos = realizadas.filter((l) => l.tipo === "SALIDA").reduce((a, l) => a.add(l.montoLocal), new D(0));
  const neto = ingresos.sub(gastos);

  const filas: FilaSocio[] = socios.map((s) => {
    const cuentasSocio = new Set(cuentas.filter((c) => c.socioId === s.id).map((c) => c.id));
    const sum = (pred: (l: (typeof realizadas)[number]) => boolean) => realizadas.filter(pred).reduce((a, l) => a.add(l.montoLocal), new D(0));
    const reintegros = sum((l) => l.tipo === "SALIDA" && !!l.cuenta && cuentasSocio.has(l.cuenta.id));
    const enPoder = sum((l) => l.tipo === "ENTRADA" && !!l.cuenta && cuentasSocio.has(l.cuenta.id));
    const retiros = movSocio.filter((m) => m.tipo === "RETIRO" && m.socioId === s.id).reduce((a, m) => a.add(dec(m.montoLocal)), new D(0));
    const transfEnviadas = movSocio.filter((m) => m.tipo === "TRANSFERENCIA" && m.socioId === s.id).reduce((a, m) => a.add(dec(m.montoLocal)), new D(0));
    const transfRecibidas = movSocio.filter((m) => m.tipo === "TRANSFERENCIA" && m.socioDestinoId === s.id).reduce((a, m) => a.add(dec(m.montoLocal)), new D(0));
    const participacion = redondear(neto.mul(dec(s.porcentaje)).div(100));
    const saldo = participacion.add(reintegros).sub(enPoder).sub(retiros).add(transfEnviadas).sub(transfRecibidas);
    return { socioId: s.id, numero: s.numero, nombre: s.nombre, color: s.color, porcentaje: dec(s.porcentaje), participacion, reintegros, enPoder, retiros, transfEnviadas, transfRecibidas, saldo };
  });

  const cajaIds = new Set(cuentas.filter((c) => c.tipo === "CAJA_COMUN").map((c) => c.id));
  const entradasCaja = realizadas.filter((l) => l.tipo === "ENTRADA" && l.cuenta && cajaIds.has(l.cuenta.id)).reduce((a, l) => a.add(l.montoLocal), new D(0));
  const salidasCaja = realizadas.filter((l) => l.tipo === "SALIDA" && l.cuenta && cajaIds.has(l.cuenta.id)).reduce((a, l) => a.add(l.montoLocal), new D(0));
  const retirosCaja = movSocio.filter((m) => m.tipo === "RETIRO" && (!m.cuentaId || cajaIds.has(m.cuentaId))).reduce((a, m) => a.add(dec(m.montoLocal)), new D(0));
  const saldoCaja = entradasCaja.sub(salidasCaja).sub(retirosCaja);
  const sumaSaldos = filas.reduce((a, f) => a.add(f.saldo), new D(0));

  return {
    periodo,
    ingresos,
    gastos,
    neto,
    filas,
    caja: { entradas: entradasCaja, salidas: salidasCaja, retiros: retirosCaja, saldo: saldoCaja },
    diferenciaRedondeo: sumaSaldos.sub(saldoCaja),
    movimientos: movSocio,
    cerrada: !!cierre?.cerrada,
    cierre,
  };
}

/** Sugerencia de transferencias mínimas para dejar todos los saldos en cero. */
export function sugerirTransferencias(filas: FilaSocio[], saldoCaja: Dec) {
  const deudores = filas.filter((f) => f.saldo.lt(0)).map((f) => ({ nombre: f.nombre, monto: f.saldo.abs() }));
  const acreedores = filas.filter((f) => f.saldo.gt(0)).map((f) => ({ nombre: f.nombre, monto: f.saldo }));
  const out: Array<{ de: string; a: string; monto: Dec }> = [];
  // Primero la Caja Común paga a los acreedores
  let caja = saldoCaja.gt(0) ? saldoCaja : new D(0);
  for (const a of acreedores) {
    if (caja.lte(0)) break;
    const m = D.min(caja, a.monto);
    out.push({ de: "Caja Común Kodra", a: a.nombre, monto: m });
    a.monto = a.monto.sub(m);
    caja = caja.sub(m);
  }
  for (const d of deudores) {
    for (const a of acreedores) {
      if (d.monto.lte(0)) break;
      if (a.monto.lte(0)) continue;
      const m = D.min(d.monto, a.monto);
      out.push({ de: d.nombre, a: a.nombre, monto: m });
      d.monto = d.monto.sub(m);
      a.monto = a.monto.sub(m);
    }
    if (d.monto.gt(0.009)) out.push({ de: d.nombre, a: "Caja Común Kodra", monto: d.monto });
  }
  return out.filter((t) => t.monto.gt(0.009));
}

export async function registrarMovSocio(
  d: { tipo: "RETIRO" | "TRANSFERENCIA"; periodo: Periodo; fecha: ISODate; socioId: string; socioDestinoId?: string | null; cuentaId?: string | null; monto: string; moneda: Moneda; notas?: string | null },
  actor: Actor
) {
  const l = await prisma.liquidacionMensual.findUnique({ where: { periodo: d.periodo } });
  if (l?.cerrada) throw new ErrorNegocio("La liquidación de ese mes está cerrada.");
  await exigirPeriodoAbierto(d.fecha);
  if (d.tipo === "TRANSFERENCIA") {
    if (!d.socioDestinoId) throw new ErrorNegocio("Elegí el socio que recibe la transferencia.", { socioDestinoId: "Obligatorio" });
    if (d.socioDestinoId === d.socioId) throw new ErrorNegocio("Origen y destino deben ser socios distintos.");
  }
  const cot = d.moneda === "USD" ? await exigirCotizacion(d.fecha) : null;
  const m = await prisma.movimientoSocio.create({
    data: {
      ...d,
      fecha: aDate(d.fecha),
      socioDestinoId: d.tipo === "TRANSFERENCIA" ? d.socioDestinoId : null,
      cuentaId: d.tipo === "RETIRO" ? d.cuentaId ?? null : null,
      cotizacion: cot,
      montoLocal: aLocal(new D(d.monto), d.moneda, cot),
      creadoPorId: actor.id!,
    },
  });
  await auditar(actor, d.tipo === "RETIRO" ? "socio.retiro" : "socio.transferencia", "MovimientoSocio", m.id, d as unknown as Prisma.InputJsonValue);
  return m;
}

export async function eliminarMovSocio(id: string, actor: Actor) {
  const m = await prisma.movimientoSocio.findUniqueOrThrow({ where: { id } });
  const l = await prisma.liquidacionMensual.findUnique({ where: { periodo: m.periodo } });
  if (l?.cerrada) throw new ErrorNegocio("La liquidación de ese mes está cerrada.");
  await prisma.movimientoSocio.delete({ where: { id } });
  await auditar(actor, "socio.movimiento.eliminar", "MovimientoSocio", id, { tipo: m.tipo, monto: m.monto.toString(), periodo: m.periodo });
}

/** Cierra el mes guardando una foto de la liquidación; impide nuevos cambios en el período. */
export async function cerrarLiquidacion(periodo: Periodo, actor: Actor) {
  const liq = await calcularLiquidacion(periodo);
  const snapshot = {
    ingresos: liq.ingresos.toFixed(2),
    gastos: liq.gastos.toFixed(2),
    neto: liq.neto.toFixed(2),
    caja: { entradas: liq.caja.entradas.toFixed(2), salidas: liq.caja.salidas.toFixed(2), retiros: liq.caja.retiros.toFixed(2), saldo: liq.caja.saldo.toFixed(2) },
    socios: liq.filas.map((f) => ({
      numero: f.numero,
      nombre: f.nombre,
      porcentaje: f.porcentaje.toFixed(4),
      participacion: f.participacion.toFixed(2),
      reintegros: f.reintegros.toFixed(2),
      enPoder: f.enPoder.toFixed(2),
      retiros: f.retiros.toFixed(2),
      transfEnviadas: f.transfEnviadas.toFixed(2),
      transfRecibidas: f.transfRecibidas.toFixed(2),
      saldo: f.saldo.toFixed(2),
    })),
  };
  await prisma.liquidacionMensual.upsert({
    where: { periodo },
    create: { periodo, cerrada: true, cerradaAt: new Date(), cerradaPorId: actor.id, snapshot },
    update: { cerrada: true, cerradaAt: new Date(), cerradaPorId: actor.id, snapshot },
  });
  await auditar(actor, "liquidacion.cerrar", "LiquidacionMensual", periodo, snapshot);
}

export async function reabrirLiquidacion(periodo: Periodo, actor: Actor) {
  await prisma.liquidacionMensual.update({ where: { periodo }, data: { cerrada: false } });
  await auditar(actor, "liquidacion.reabrir", "LiquidacionMensual", periodo);
}

/** Balance histórico de los socios (RF-REP-01): saldos acumulados mes a mes. */
export async function balanceHistorico(periodos: Periodo[]) {
  const out = [];
  for (const p of periodos) {
    const l = await calcularLiquidacion(p);
    out.push({ periodo: p, neto: l.neto, filas: l.filas.map((f) => ({ nombre: f.nombre, participacion: f.participacion, saldo: f.saldo, retiros: f.retiros })) });
  }
  return out;
}

export { filtroMes };

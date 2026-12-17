/** Reportes analíticos (RF-REP-01). Todo en moneda local (ARS). */
import { prisma } from "@/lib/db";
import { D, dec, type Dec } from "@/lib/dinero";
import { aDate, moverPeriodo, rangoMes, type Periodo } from "@/lib/fechas";
import { TIPO_COBRO } from "@/lib/etiquetas";
import { resumenMes } from "@/modules/finanzas/servicio";
import { balanceHistorico } from "@/modules/finanzas/liquidacion";

export function periodosEntre(desde: Periodo, hasta: Periodo): Periodo[] {
  const out: Periodo[] = [];
  let p = desde;
  while (p <= hasta && out.length < 36) {
    out.push(p);
    p = moverPeriodo(p, 1);
  }
  return out;
}

export async function evolucionMensual(periodos: Periodo[]) {
  const filas = [];
  for (const p of periodos) {
    const r = await resumenMes(p);
    filas.push({ periodo: p, cobrado: r.cobradoClientes, otros: r.otrasEntradas, gastos: r.gastos, neto: r.netoReal });
  }
  return filas;
}

export async function reportesRango(desde: Periodo, hasta: Periodo) {
  const rango = { gte: aDate(rangoMes(desde).desde), lt: aDate(rangoMes(hasta).hastaExclusivo) };
  const [items, gastosProyecto] = await Promise.all([
    prisma.pagoItem.findMany({
      where: { pago: { anulado: false, fecha: rango } },
      include: { cobro: { include: { proyecto: { include: { cliente: { select: { id: true, nombre: true } } } } } } },
    }),
    prisma.movimientoFinanciero.findMany({ where: { estado: "REALIZADO", tipo: "SALIDA", fecha: rango, proyectoId: { not: null } }, include: { proyecto: { select: { id: true, nombre: true } } } }),
  ]);
  const porTipo = new Map<string, Dec>();
  const porCliente = new Map<string, { nombre: string; total: Dec }>();
  const porProyecto = new Map<string, { nombre: string; cliente: string; cobrado: Dec; gastos: Dec }>();
  for (const i of items) {
    const local = dec(i.montoLocal);
    const t = TIPO_COBRO[i.cobro.tipo];
    porTipo.set(t, (porTipo.get(t) ?? new D(0)).add(local));
    const cli = i.cobro.proyecto.cliente;
    const c = porCliente.get(cli.id) ?? { nombre: cli.nombre, total: new D(0) };
    c.total = c.total.add(local);
    porCliente.set(cli.id, c);
    const p = porProyecto.get(i.cobro.proyectoId) ?? { nombre: i.cobro.proyecto.nombre, cliente: cli.nombre, cobrado: new D(0), gastos: new D(0) };
    p.cobrado = p.cobrado.add(local);
    porProyecto.set(i.cobro.proyectoId, p);
  }
  for (const g of gastosProyecto) {
    if (!g.proyecto) continue;
    const p = porProyecto.get(g.proyecto.id) ?? { nombre: g.proyecto.nombre, cliente: "", cobrado: new D(0), gastos: new D(0) };
    p.gastos = p.gastos.add(dec(g.montoLocal));
    porProyecto.set(g.proyecto.id, p);
  }
  return {
    porTipo: [...porTipo.entries()].map(([tipo, total]) => ({ tipo, total })).sort((a, b) => b.total.cmp(a.total)),
    porCliente: [...porCliente.values()].sort((a, b) => b.total.cmp(a.total)),
    margenes: [...porProyecto.values()]
      .map((p) => ({ ...p, neto: p.cobrado.sub(p.gastos), margen: p.cobrado.isZero() ? null : p.cobrado.sub(p.gastos).div(p.cobrado).mul(100) }))
      .sort((a, b) => b.neto.cmp(a.neto)),
  };
}

export { balanceHistorico };

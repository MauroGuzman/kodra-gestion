/**
 * Finanzas del estudio (RF-FIN) — todo por mes calendario (día 1 al último día).
 *  - Movimientos manuales: gastos operativos (servidores, IA/Claude, herramientas,
 *    impuestos…) e ingresos no vinculados a cobros.
 *  - Sincronización con Cobros SIN doble carga: pagos de clientes = entradas realizadas;
 *    cobros pendientes = entradas futuras. Se leen en vivo (sólo lectura desde Finanzas).
 *  - Consolidación en ARS: realizados a la cotización del día de pago (fijada al
 *    realizarse); futuros a la cotización vigente de hoy (RF-FIN-09).
 */
import type { EstadoMovimiento, MedioPago, Moneda, Prisma, TipoMovimiento } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { auditar, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { D, aLocal, dec, type Dec } from "@/lib/dinero";
import { aDate, aISO, filtroMes, hoy, sumarMeses, type ISODate, type Periodo } from "@/lib/fechas";
import { exigirCotizacion, valorCotizacion } from "@/modules/cotizacion/servicio";
import { exigirPeriodoAbierto } from "./periodos";

export type DatosMovimiento = {
  tipo: TipoMovimiento;
  estado: EstadoMovimiento;
  fecha: ISODate;
  monto: string;
  moneda: Moneda;
  descripcion: string;
  categoriaId: string;
  centroCosto?: string | null;
  proyectoId?: string | null;
  cuentaId: string;
  medio?: MedioPago | null;
  notas?: string | null;
  idExterno?: string | null;
};

async function valuar(d: { estado: EstadoMovimiento; moneda: Moneda; monto: string; fecha: ISODate }, tx: Tx) {
  if (d.estado !== "REALIZADO") return { cotizacion: null, montoLocal: null };
  if (d.moneda === "ARS") return { cotizacion: null, montoLocal: new D(d.monto).toFixed(2) };
  const cot = await exigirCotizacion(d.fecha, tx);
  return { cotizacion: cot, montoLocal: aLocal(new D(d.monto), "USD", cot).toFixed(2) };
}

async function validar(d: DatosMovimiento, tx: Tx) {
  if (!new D(d.monto).gt(0)) throw new ErrorNegocio("El monto debe ser mayor a cero.", { monto: "Debe ser mayor a cero" });
  const [cat, cuenta] = await Promise.all([tx.categoriaFinanciera.findUnique({ where: { id: d.categoriaId } }), tx.cuenta.findUnique({ where: { id: d.cuentaId } })]);
  if (!cat || !cat.activa) throw new ErrorNegocio("Categoría inválida.", { categoriaId: "Inválida" });
  if (!cuenta) throw new ErrorNegocio("Cuenta / pagador inválido.", { cuentaId: "Inválida" });
  if (d.proyectoId && !(await tx.proyecto.findUnique({ where: { id: d.proyectoId } }))) throw new ErrorNegocio("Proyecto inválido.", { proyectoId: "Inválido" });
  if (d.estado === "REALIZADO") await exigirPeriodoAbierto(d.fecha, tx);
}

export async function crearMovimiento(d: DatosMovimiento, actor: Actor, extra?: { recurrenciaId?: string; apiKeyId?: string }, txIn?: Tx) {
  const run = async (tx: Tx) => {
    if (d.idExterno) {
      const ya = await tx.movimientoFinanciero.findUnique({ where: { idExterno: d.idExterno } });
      if (ya) return { movimiento: ya, duplicado: true };
    }
    await validar(d, tx);
    const v = await valuar(d, tx);
    const m = await tx.movimientoFinanciero.create({
      data: {
        ...d,
        fecha: aDate(d.fecha),
        centroCosto: d.centroCosto ?? null,
        proyectoId: d.proyectoId ?? null,
        medio: d.medio ?? null,
        notas: d.notas ?? null,
        idExterno: d.idExterno ?? null,
        cotizacion: v.cotizacion,
        montoLocal: v.montoLocal,
        recurrenciaId: extra?.recurrenciaId ?? null,
        apiKeyId: extra?.apiKeyId ?? null,
        creadoPorId: actor.tipo === "USUARIO" ? actor.id : null,
      },
    });
    await auditar(actor, "movimiento.crear", "MovimientoFinanciero", m.id, { ...d }, { proyectoId: d.proyectoId ?? null, tx });
    return { movimiento: m, duplicado: false };
  };
  return txIn ? run(txIn) : prisma.$transaction(run);
}

export async function editarMovimiento(id: string, d: DatosMovimiento, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const antes = await tx.movimientoFinanciero.findUniqueOrThrow({ where: { id } });
    if (antes.estado === "REALIZADO") await exigirPeriodoAbierto(aISO(antes.fecha)!, tx);
    await validar(d, tx);
    const v = await valuar(d, tx);
    const m = await tx.movimientoFinanciero.update({
      where: { id },
      data: {
        ...d,
        idExterno: d.idExterno ?? antes.idExterno,
        fecha: aDate(d.fecha),
        centroCosto: d.centroCosto ?? null,
        proyectoId: d.proyectoId ?? null,
        medio: d.medio ?? null,
        notas: d.notas ?? null,
        cotizacion: v.cotizacion,
        montoLocal: v.montoLocal,
      },
    });
    await auditar(actor, "movimiento.editar", "MovimientoFinanciero", id, { antes: { monto: antes.monto.toString(), fecha: aISO(antes.fecha), estado: antes.estado }, despues: d }, { proyectoId: m.proyectoId, tx });
    return m;
  });
}

export async function eliminarMovimiento(id: string, actor: Actor) {
  const m = await prisma.movimientoFinanciero.findUniqueOrThrow({ where: { id } });
  if (m.estado === "REALIZADO") await exigirPeriodoAbierto(aISO(m.fecha)!);
  await prisma.movimientoFinanciero.delete({ where: { id } });
  await auditar(actor, "movimiento.eliminar", "MovimientoFinanciero", id, { descripcion: m.descripcion, monto: m.monto.toString(), moneda: m.moneda, fecha: aISO(m.fecha) }, { proyectoId: m.proyectoId });
}

/** RF-FIN-07: futuro → realizado con fecha efectiva (fija la cotización de ese día). */
export async function realizarMovimiento(id: string, fechaEfectiva: ISODate, actor: Actor, montoFinal?: string) {
  return prisma.$transaction(async (tx) => {
    const m = await tx.movimientoFinanciero.findUniqueOrThrow({ where: { id } });
    if (m.estado === "REALIZADO") throw new ErrorNegocio("El movimiento ya está realizado.");
    await exigirPeriodoAbierto(fechaEfectiva, tx);
    const monto = montoFinal ?? m.monto.toString();
    const v = await valuar({ estado: "REALIZADO", moneda: m.moneda, monto, fecha: fechaEfectiva }, tx);
    const r = await tx.movimientoFinanciero.update({
      where: { id },
      data: { estado: "REALIZADO", fecha: aDate(fechaEfectiva), monto, cotizacion: v.cotizacion, montoLocal: v.montoLocal },
    });
    await auditar(actor, "movimiento.realizar", "MovimientoFinanciero", id, { fechaPrevista: aISO(m.fecha), fechaEfectiva, monto }, { proyectoId: m.proyectoId, tx });
    return r;
  });
}

/** RF-FIN-08: gasto fijo mensual recurrente durante N meses (genera los futuros). */
export async function crearRecurrencia(
  d: { descripcion: string; categoriaId: string; monto: string; moneda: Moneda; cuentaId: string; proyectoId?: string | null; diaMes: number; desde: ISODate; meses: number; medio?: MedioPago | null },
  actor: Actor
) {
  if (d.meses < 1 || d.meses > 60) throw new ErrorNegocio("La cantidad de meses debe estar entre 1 y 60.");
  return prisma.$transaction(async (tx) => {
    const r = await tx.recurrenciaGasto.create({
      data: { descripcion: d.descripcion, categoriaId: d.categoriaId, monto: d.monto, moneda: d.moneda, cuentaId: d.cuentaId, proyectoId: d.proyectoId ?? null, diaMes: d.diaMes, desde: aDate(d.desde), meses: d.meses, creadoPorId: actor.id },
    });
    const base = `${d.desde.slice(0, 7)}-01`;
    for (let i = 0; i < d.meses; i++) {
      const mes = sumarMeses(base, i).slice(0, 7);
      const [y, mm] = mes.split("-").map(Number);
      const ultimo = new Date(Date.UTC(y, mm, 0)).getUTCDate();
      const fecha = `${mes}-${String(Math.min(d.diaMes, ultimo)).padStart(2, "0")}`;
      if (fecha < d.desde) continue;
      await tx.movimientoFinanciero.create({
        data: {
          tipo: "SALIDA",
          estado: "FUTURO",
          fecha: aDate(fecha),
          monto: d.monto,
          moneda: d.moneda,
          descripcion: `${d.descripcion} (${i + 1}/${d.meses})`,
          categoriaId: d.categoriaId,
          cuentaId: d.cuentaId,
          proyectoId: d.proyectoId ?? null,
          medio: d.medio ?? null,
          recurrenciaId: r.id,
          creadoPorId: actor.id,
        },
      });
    }
    await auditar(actor, "recurrencia.crear", "RecurrenciaGasto", r.id, d, { tx });
    return r;
  });
}

/** Cancela los períodos futuros pendientes de una recurrencia. */
export async function cancelarRecurrencia(id: string, actor: Actor) {
  const n = await prisma.movimientoFinanciero.deleteMany({ where: { recurrenciaId: id, estado: "FUTURO" } });
  await auditar(actor, "recurrencia.cancelar", "RecurrenciaGasto", id, { futurosEliminados: n.count });
  return n.count;
}

// -----------------------------------------------------------------------------
//  Vista unificada del mes
// -----------------------------------------------------------------------------

export type Linea = {
  id: string;
  origen: "MOVIMIENTO" | "PAGO_CLIENTE" | "COBRO_PENDIENTE";
  tipo: TipoMovimiento;
  estado: "REALIZADO" | "FUTURO" | "ATRASADO";
  fecha: ISODate;
  descripcion: string;
  monto: Dec;
  moneda: Moneda;
  cotizacion: Dec | null;
  montoLocal: Dec;
  categoria: { id: string; nombre: string; color: string } | null;
  proyecto: { id: string; nombre: string } | null;
  cuenta: { id: string; nombre: string; socioId: string | null } | null;
  medio: MedioPago | null;
  centroCosto: string | null;
  soloLectura: boolean;
  recurrenciaId?: string | null;
  notas?: string | null;
};

export type FiltrosFinanzas = {
  periodo?: Periodo | null; // null = todos los meses
  desde?: ISODate;
  hasta?: ISODate;
  tipo?: TipoMovimiento;
  estado?: "REALIZADO" | "FUTURO" | "ATRASADO";
  categoriaId?: string;
  proyectoId?: string;
  cuentaId?: string;
  socioId?: string;
  medio?: MedioPago;
};

function rangoFecha(f: FiltrosFinanzas): Prisma.DateTimeFilter | undefined {
  if (f.periodo) return filtroMes(f.periodo);
  if (f.desde || f.hasta) return { ...(f.desde ? { gte: aDate(f.desde) } : {}), ...(f.hasta ? { lte: aDate(f.hasta) } : {}) };
  return undefined;
}

export async function lineasFinanzas(f: FiltrosFinanzas): Promise<Linea[]> {
  const rango = rangoFecha(f);
  const h = hoy();
  const cotHoy = await valorCotizacion(h);
  const cuentaFiltro: Prisma.CuentaWhereInput | undefined = f.cuentaId ? { id: f.cuentaId } : f.socioId ? { socioId: f.socioId } : undefined;
  const lineas: Linea[] = [];

  // 1) Movimientos manuales
  if (!f.tipo || f.tipo === "ENTRADA" || f.tipo === "SALIDA") {
    const movs = await prisma.movimientoFinanciero.findMany({
      where: {
        ...(rango ? { fecha: rango } : {}),
        ...(f.tipo ? { tipo: f.tipo } : {}),
        ...(f.categoriaId ? { categoriaId: f.categoriaId } : {}),
        ...(f.proyectoId ? { proyectoId: f.proyectoId } : {}),
        ...(cuentaFiltro ? { cuenta: cuentaFiltro } : {}),
        ...(f.medio ? { medio: f.medio } : {}),
      },
      include: { categoria: true, proyecto: { select: { id: true, nombre: true } }, cuenta: true },
      orderBy: { fecha: "asc" },
    });
    for (const m of movs) {
      const fecha = aISO(m.fecha)!;
      const estado = m.estado === "REALIZADO" ? "REALIZADO" : fecha < h ? "ATRASADO" : "FUTURO";
      const local = m.estado === "REALIZADO" ? dec(m.montoLocal) : m.moneda === "USD" ? (cotHoy ? aLocal(dec(m.monto), "USD", cotHoy) : new D(0)) : dec(m.monto);
      lineas.push({
        id: m.id,
        origen: "MOVIMIENTO",
        tipo: m.tipo,
        estado,
        fecha,
        descripcion: m.descripcion,
        monto: dec(m.monto),
        moneda: m.moneda,
        cotizacion: m.estado === "REALIZADO" ? (m.cotizacion ? dec(m.cotizacion) : null) : m.moneda === "USD" ? cotHoy : null,
        montoLocal: local,
        categoria: { id: m.categoria.id, nombre: m.categoria.nombre, color: m.categoria.color },
        proyecto: m.proyecto,
        cuenta: { id: m.cuenta.id, nombre: m.cuenta.nombre, socioId: m.cuenta.socioId },
        medio: m.medio,
        centroCosto: m.centroCosto,
        soloLectura: false,
        recurrenciaId: m.recurrenciaId,
        notas: m.notas,
      });
    }
  }

  // 2) Cobros → entradas (sin doble carga). No tienen categoría de gasto.
  const incluirCobros = (!f.tipo || f.tipo === "ENTRADA") && !f.categoriaId;
  if (incluirCobros) {
    const items = await prisma.pagoItem.findMany({
      where: {
        pago: { anulado: false, ...(rango ? { fecha: rango } : {}), ...(cuentaFiltro ? { cuenta: cuentaFiltro } : {}), ...(f.medio ? { medio: f.medio } : {}) },
        ...(f.proyectoId ? { cobro: { proyectoId: f.proyectoId } } : {}),
      },
      include: { pago: { include: { cuenta: true } }, cobro: { include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } } } },
    });
    for (const it of items) {
      lineas.push({
        id: it.id,
        origen: "PAGO_CLIENTE",
        tipo: "ENTRADA",
        estado: "REALIZADO",
        fecha: aISO(it.pago.fecha)!,
        descripcion: `${it.cobro.descripcion} · ${it.cobro.proyecto.cliente.nombre}`,
        monto: dec(it.monto),
        moneda: it.moneda,
        cotizacion: it.cotizacion ? dec(it.cotizacion) : null,
        montoLocal: dec(it.montoLocal),
        categoria: null,
        proyecto: { id: it.cobro.proyecto.id, nombre: it.cobro.proyecto.nombre },
        cuenta: { id: it.pago.cuenta.id, nombre: it.pago.cuenta.nombre, socioId: it.pago.cuenta.socioId },
        medio: it.pago.medio,
        centroCosto: null,
        soloLectura: true,
      });
    }
    if (!f.cuentaId && !f.socioId && !f.medio) {
      const pendientes = await prisma.cobro.findMany({
        where: { estado: { in: ["PENDIENTE", "PARCIAL"] }, ...(rango ? { fechaVencimiento: rango } : {}), ...(f.proyectoId ? { proyectoId: f.proyectoId } : {}) },
        include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } },
      });
      for (const c of pendientes) {
        const saldo = dec(c.monto).sub(dec(c.montoPagado));
        const fecha = aISO(c.fechaVencimiento)!;
        lineas.push({
          id: c.id,
          origen: "COBRO_PENDIENTE",
          tipo: "ENTRADA",
          estado: fecha < h ? "ATRASADO" : "FUTURO",
          fecha,
          descripcion: `${c.descripcion} · ${c.proyecto.cliente.nombre}`,
          monto: saldo,
          moneda: c.moneda,
          cotizacion: c.moneda === "USD" ? cotHoy : null,
          montoLocal: c.moneda === "USD" ? (cotHoy ? aLocal(saldo, "USD", cotHoy) : new D(0)) : saldo,
          categoria: null,
          proyecto: { id: c.proyecto.id, nombre: c.proyecto.nombre },
          cuenta: null,
          medio: null,
          centroCosto: null,
          soloLectura: true,
        });
      }
    }
  }
  const filtradas = f.estado ? lineas.filter((l) => l.estado === f.estado) : lineas;
  return filtradas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}

/** RF-FIN-04 / RF-PAN-01: resumen del mes calendario en moneda local. */
export async function resumenMes(periodo: Periodo) {
  const lineas = await lineasFinanzas({ periodo });
  const cero = () => new D(0);
  const r = {
    cobradoClientes: cero(),
    otrasEntradas: cero(),
    gastos: cero(),
    entradasFuturas: cero(),
    salidasFuturas: cero(),
    atrasadoEntradas: cero(),
    atrasadoSalidas: cero(),
    porProyecto: new Map<string, { nombre: string; cobrado: Dec; gastos: Dec }>(),
    porCategoria: new Map<string, { nombre: string; color: string; total: Dec }>(),
    porCliente: new Map<string, Dec>(),
  };
  for (const l of lineas) {
    if (l.estado === "REALIZADO") {
      if (l.tipo === "ENTRADA") {
        if (l.origen === "PAGO_CLIENTE") r.cobradoClientes = r.cobradoClientes.add(l.montoLocal);
        else r.otrasEntradas = r.otrasEntradas.add(l.montoLocal);
        if (l.proyecto) {
          const p = r.porProyecto.get(l.proyecto.id) ?? { nombre: l.proyecto.nombre, cobrado: cero(), gastos: cero() };
          p.cobrado = p.cobrado.add(l.montoLocal);
          r.porProyecto.set(l.proyecto.id, p);
        }
      } else {
        r.gastos = r.gastos.add(l.montoLocal);
        if (l.categoria) {
          const c = r.porCategoria.get(l.categoria.id) ?? { nombre: l.categoria.nombre, color: l.categoria.color, total: cero() };
          c.total = c.total.add(l.montoLocal);
          r.porCategoria.set(l.categoria.id, c);
        }
        if (l.proyecto) {
          const p = r.porProyecto.get(l.proyecto.id) ?? { nombre: l.proyecto.nombre, cobrado: cero(), gastos: cero() };
          p.gastos = p.gastos.add(l.montoLocal);
          r.porProyecto.set(l.proyecto.id, p);
        }
      }
    } else {
      if (l.tipo === "ENTRADA") {
        r.entradasFuturas = r.entradasFuturas.add(l.montoLocal);
        if (l.estado === "ATRASADO") r.atrasadoEntradas = r.atrasadoEntradas.add(l.montoLocal);
      } else {
        r.salidasFuturas = r.salidasFuturas.add(l.montoLocal);
        if (l.estado === "ATRASADO") r.atrasadoSalidas = r.atrasadoSalidas.add(l.montoLocal);
      }
    }
  }
  const ingresos = r.cobradoClientes.add(r.otrasEntradas);
  const netoReal = ingresos.sub(r.gastos);
  const netoProyectado = netoReal.add(r.entradasFuturas).sub(r.salidasFuturas);
  return { ...r, ingresos, netoReal, netoProyectado, lineas };
}

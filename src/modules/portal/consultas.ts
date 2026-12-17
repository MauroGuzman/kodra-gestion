/**
 * Datos del cliente para el portal (RF-POR-03) y la API de clientes (RF-API-01).
 * Todas las consultas se filtran por clienteId: aislamiento total entre empresas.
 * Nunca se exponen notas internas, credenciales, costos internos ni datos de otros clientes.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { aDate, aISO, hoy } from "@/lib/fechas";
import { dec } from "@/lib/dinero";
import { saldoPorMoneda } from "@/modules/clientes/servicio";
import { ESTADO_COBRO, ESTADO_PROYECTO, TIPO_COBRO, TIPO_PROYECTO, MEDIO_PAGO, ESTADO_CAMBIO } from "@/lib/etiquetas";

export async function proyectosCliente(clienteId: string, soloProyectoId?: string) {
  const ps = await prisma.proyecto.findMany({
    where: { clienteId, ...(soloProyectoId ? { id: soloProyectoId } : {}) },
    select: {
      id: true,
      nombre: true,
      tipo: true,
      estado: true,
      fechaInicio: true,
      fechaEntrega: true,
      urlPublica: true,
      logoId: true,
      color: true,
      checklists: { select: { nombre: true, fase: true, items: { select: { completado: true } } } },
    },
    orderBy: [{ estado: "asc" }, { nombre: "asc" }],
  });
  return ps.map((p) => {
    const items = p.checklists.flatMap((c) => c.items);
    return {
      id: p.id,
      nombre: p.nombre,
      tipo: p.tipo,
      tipoTexto: TIPO_PROYECTO[p.tipo],
      estado: p.estado,
      estadoTexto: ESTADO_PROYECTO[p.estado],
      fechaInicio: aISO(p.fechaInicio),
      fechaEntrega: aISO(p.fechaEntrega),
      url: p.urlPublica,
      logoId: p.logoId,
      color: p.color,
      avance: items.length ? Math.round((items.filter((i) => i.completado).length / items.length) * 100) : null,
      checklists: p.checklists.map((c) => ({ nombre: c.nombre, fase: c.fase, total: c.items.length, completados: c.items.filter((i) => i.completado).length })),
    };
  });
}

export async function resumenCuenta(clienteId: string, soloProyectoId?: string) {
  const where: Prisma.CobroWhereInput = { proyecto: { clienteId }, ...(soloProyectoId ? { proyectoId: soloProyectoId } : {}) };
  const [s, planes] = await Promise.all([saldoPorMoneda(where), planesCliente(clienteId, soloProyectoId)]);
  return {
    saldo: { ARS: s.saldo.ARS.toFixed(2), USD: s.saldo.USD.toFixed(2) },
    vencido: { ARS: s.vencido.ARS.toFixed(2), USD: s.vencido.USD.toFixed(2) },
    proximoVencimiento: aISO(s.proximoVencimiento),
    cobrosPendientes: s.cantidad,
    planes,
  };
}

export async function cobrosCliente(clienteId: string, opts: { soloPendientes?: boolean; proyectoId?: string; desde?: string; hasta?: string } = {}) {
  const h = hoy();
  const cs = await prisma.cobro.findMany({
    where: {
      proyecto: { clienteId },
      estado: opts.soloPendientes ? { in: ["PENDIENTE", "PARCIAL"] } : { not: "ANULADO" },
      ...(opts.proyectoId ? { proyectoId: opts.proyectoId } : {}),
      ...(opts.desde || opts.hasta ? { fechaVencimiento: { ...(opts.desde ? { gte: aDate(opts.desde) } : {}), ...(opts.hasta ? { lte: aDate(opts.hasta) } : {}) } } : {}),
    },
    select: { id: true, tipo: true, descripcion: true, monto: true, montoPagado: true, moneda: true, fechaVencimiento: true, estado: true, periodo: true, proyecto: { select: { id: true, nombre: true } }, documentos: { select: { documento: { select: { id: true, tipo: true, numero: true } } } } },
    orderBy: { fechaVencimiento: "desc" },
    take: 500,
  });
  return cs.map((c) => {
    const venc = aISO(c.fechaVencimiento)!;
    const pendiente = c.estado === "PENDIENTE" || c.estado === "PARCIAL";
    return {
      id: c.id,
      proyecto: c.proyecto,
      tipo: c.tipo,
      tipoTexto: TIPO_COBRO[c.tipo],
      descripcion: c.descripcion,
      periodo: c.periodo,
      moneda: c.moneda,
      monto: c.monto.toFixed(2),
      pagado: c.montoPagado.toFixed(2),
      saldo: dec(c.monto).sub(dec(c.montoPagado)).toFixed(2),
      vencimiento: venc,
      estado: c.estado,
      estadoTexto: ESTADO_COBRO[c.estado],
      vencido: pendiente && venc < h,
      recibos: c.documentos.filter((d) => d.documento.tipo === "RECIBO_COBRO").map((d) => ({ id: d.documento.id, numero: d.documento.numero })),
    };
  });
}

export async function pagosCliente(clienteId: string, opts: { proyectoId?: string; desde?: string; hasta?: string } = {}) {
  const items = await prisma.pagoItem.findMany({
    where: {
      cobro: { proyecto: { clienteId }, ...(opts.proyectoId ? { proyectoId: opts.proyectoId } : {}) },
      pago: { anulado: false, ...(opts.desde || opts.hasta ? { fecha: { ...(opts.desde ? { gte: aDate(opts.desde) } : {}), ...(opts.hasta ? { lte: aDate(opts.hasta) } : {}) } } : {}) },
    },
    select: {
      monto: true,
      moneda: true,
      pago: { select: { id: true, fecha: true, medio: true, documentos: { select: { id: true, tipo: true, numero: true } } } },
      cobro: { select: { id: true, descripcion: true, proyecto: { select: { id: true, nombre: true } } } },
    },
    orderBy: { pago: { fecha: "desc" } },
    take: 500,
  });
  const porPago = new Map<string, { id: string; fecha: string; medio: string; medioTexto: string; comprobantes: Array<{ id: string; numero: number }>; items: Array<{ cobroId: string; descripcion: string; proyecto: { id: string; nombre: string }; monto: string; moneda: string }> }>();
  for (const i of items) {
    const p = porPago.get(i.pago.id) ?? {
      id: i.pago.id,
      fecha: aISO(i.pago.fecha)!,
      medio: i.pago.medio,
      medioTexto: MEDIO_PAGO[i.pago.medio],
      comprobantes: i.pago.documentos.map((d) => ({ id: d.id, numero: d.numero })),
      items: [],
    };
    p.items.push({ cobroId: i.cobro.id, descripcion: i.cobro.descripcion, proyecto: i.cobro.proyecto, monto: i.monto.toFixed(2), moneda: i.moneda });
    porPago.set(p.id, p);
  }
  return [...porPago.values()];
}

export async function planesCliente(clienteId: string, soloProyectoId?: string) {
  const subs = await prisma.suscripcion.findMany({
    where: { activa: true, proyecto: { clienteId }, ...(soloProyectoId ? { proyectoId: soloProyectoId } : {}) },
    select: { id: true, tarifa: true, moneda: true, diaCobro: true, fechaInicio: true, plan: { select: { nombre: true, alcance: true } }, proyecto: { select: { id: true, nombre: true } } },
  });
  return subs.map((s) => ({ id: s.id, plan: s.plan.nombre, alcance: s.plan.alcance, tarifa: s.tarifa.toFixed(2), moneda: s.moneda, diaCobro: s.diaCobro, desde: aISO(s.fechaInicio), proyecto: s.proyecto }));
}

export async function presupuestosCliente(clienteId: string, soloProyectoId?: string) {
  const cs = await prisma.pedidoCambio.findMany({
    where: { proyecto: { clienteId }, ...(soloProyectoId ? { proyectoId: soloProyectoId } : {}) },
    select: { id: true, titulo: true, descripcion: true, origen: true, estado: true, monto: true, moneda: true, plazoDias: true, presupuestadoAt: true, respondidoAt: true, respuestaNota: true, entregadoAt: true, createdAt: true, proyecto: { select: { id: true, nombre: true } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return cs.map((c) => ({
    id: c.id,
    proyecto: c.proyecto,
    titulo: c.titulo,
    descripcion: c.descripcion,
    origen: c.origen,
    estado: c.estado,
    estadoTexto: ESTADO_CAMBIO[c.estado],
    monto: c.estado === "PEDIDO" ? null : (c.monto?.toFixed(2) ?? null),
    moneda: c.estado === "PEDIDO" ? null : c.moneda,
    plazoDias: c.plazoDias,
    solicitadoAt: c.createdAt.toISOString(),
    presupuestadoAt: c.presupuestadoAt?.toISOString() ?? null,
    respondidoAt: c.respondidoAt?.toISOString() ?? null,
    respuestaNota: c.respuestaNota,
    entregadoAt: c.entregadoAt?.toISOString() ?? null,
  }));
}

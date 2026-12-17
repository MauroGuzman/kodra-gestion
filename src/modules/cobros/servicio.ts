/**
 * Motor de Cobros y Pagos (RF-COB).
 *  - Un Cobro es lo que el cliente debe; un Pago es dinero efectivamente acreditado.
 *  - Un Pago (cabecera) puede saldar varios cobros (PagoItem) → comprobante agrupado.
 *  - El estado del cobro (PENDIENTE/PARCIAL/PAGADO) se recalcula siempre en la misma
 *    transacción, con bloqueo de filas para impedir sobrepagos concurrentes.
 *  - Pagos en USD guardan la cotización del día de acreditación y su equivalente en ARS.
 */
import type { MedioPago, Moneda, Prisma, TipoCobro, TipoDocumento } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { auditar, bitacora, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { aDate, formatFecha, type ISODate } from "@/lib/fechas";
import { D, aLocal, dec, formatMonto } from "@/lib/dinero";
import { exigirCotizacion } from "@/modules/cotizacion/servicio";
import { TIPO_COBRO } from "@/lib/etiquetas";
import { exigirPeriodoAbierto } from "@/modules/finanzas/periodos";

export type NuevoCobro = {
  proyectoId: string;
  tipo: TipoCobro;
  descripcion: string;
  monto: string;
  moneda: Moneda;
  fechaVencimiento: ISODate;
  periodo?: string | null;
  claveUnica?: string | null;
  suscripcionId?: string | null;
  renovacionId?: string | null;
};

export async function siguienteNumero(tx: Tx, nombre: TipoDocumento): Promise<number> {
  const r = await tx.$queryRaw<{ ultimo: number }[]>`
    INSERT INTO "Secuencia" ("nombre", "ultimo") VALUES (${nombre}, 1)
    ON CONFLICT ("nombre") DO UPDATE SET "ultimo" = "Secuencia"."ultimo" + 1
    RETURNING "ultimo"`;
  return Number(r[0].ultimo);
}

export async function crearCobro(d: NuevoCobro, actor: Actor, tx?: Tx) {
  if (!new D(d.monto).gt(0)) throw new ErrorNegocio("El monto debe ser mayor a cero.");
  const run = async (t: Tx) => {
    const c = await t.cobro.create({
      data: {
        proyectoId: d.proyectoId,
        tipo: d.tipo,
        descripcion: d.descripcion,
        monto: d.monto,
        moneda: d.moneda,
        fechaVencimiento: aDate(d.fechaVencimiento),
        periodo: d.periodo ?? null,
        claveUnica: d.claveUnica ?? null,
        suscripcionId: d.suscripcionId ?? null,
        renovacionId: d.renovacionId ?? null,
        creadoPorId: actor.tipo === "USUARIO" ? actor.id : null,
      },
    });
    await bitacora(
      d.proyectoId,
      "COBRO",
      `Cobro creado: ${TIPO_COBRO[d.tipo]} · "${d.descripcion}" por ${formatMonto(d.monto, d.moneda)}, vence ${formatFecha(d.fechaVencimiento)}`,
      actor,
      { cobroId: c.id },
      t
    );
    await auditar(actor, "cobro.crear", "Cobro", c.id, { monto: d.monto, moneda: d.moneda, tipo: d.tipo }, { proyectoId: d.proyectoId, tx: t });
    return c;
  };
  return tx ? run(tx) : prisma.$transaction(run);
}

export async function editarCobro(id: string, d: { descripcion: string; monto: string; fechaVencimiento: ISODate }, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.cobro.findUniqueOrThrow({ where: { id } });
    if (c.estado === "ANULADO") throw new ErrorNegocio("No se puede editar un cobro anulado. Reabrilo primero.");
    if (new D(d.monto).lt(c.montoPagado)) throw new ErrorNegocio(`El monto no puede ser menor a lo ya pagado (${formatMonto(c.montoPagado, c.moneda)}).`);
    await tx.cobro.update({ where: { id }, data: { descripcion: d.descripcion, monto: d.monto, fechaVencimiento: aDate(d.fechaVencimiento) } });
    await recalcularCobro(tx, id);
    await bitacora(c.proyectoId, "COBRO", `Cobro editado: "${d.descripcion}" ${formatMonto(d.monto, c.moneda)}, vence ${formatFecha(d.fechaVencimiento)}`, actor, { cobroId: id }, tx);
    await auditar(actor, "cobro.editar", "Cobro", id, { antes: { monto: c.monto.toString(), venc: c.fechaVencimiento }, despues: d }, { proyectoId: c.proyectoId, tx });
  });
}

/** Recalcula montoPagado y estado a partir de los pagos no anulados. */
export async function recalcularCobro(tx: Tx, cobroId: string) {
  const c = await tx.cobro.findUniqueOrThrow({ where: { id: cobroId } });
  const agg = await tx.pagoItem.aggregate({ where: { cobroId, pago: { anulado: false } }, _sum: { monto: true } });
  const pagado = dec(agg._sum.monto);
  let estado = c.estado;
  if (c.estado !== "ANULADO") estado = pagado.gte(c.monto) ? "PAGADO" : pagado.gt(0) ? "PARCIAL" : "PENDIENTE";
  return tx.cobro.update({ where: { id: cobroId }, data: { montoPagado: pagado, estado } });
}

export async function anularCobro(id: string, motivo: string, actor: Actor) {
  await prisma.$transaction(async (tx) => {
    const c = await tx.cobro.findUniqueOrThrow({ where: { id } });
    if (c.estado === "ANULADO") throw new ErrorNegocio("El cobro ya está anulado.");
    if (dec(c.montoPagado).gt(0)) throw new ErrorNegocio("El cobro tiene pagos registrados: anulá primero esos pagos.");
    await tx.cobro.update({ where: { id }, data: { estado: "ANULADO", anuladoAt: new Date(), anuladoPorId: actor.id, motivoAnulacion: motivo || null } });
    await bitacora(c.proyectoId, "COBRO", `Cobro anulado: "${c.descripcion}"${motivo ? ` · motivo: ${motivo}` : ""}`, actor, { cobroId: id }, tx);
    await auditar(actor, "cobro.anular", "Cobro", id, { motivo }, { proyectoId: c.proyectoId, tx });
  });
}

export async function reabrirCobro(id: string, actor: Actor) {
  await prisma.$transaction(async (tx) => {
    const c = await tx.cobro.findUniqueOrThrow({ where: { id } });
    if (c.estado !== "ANULADO") throw new ErrorNegocio("Sólo se pueden reabrir cobros anulados.");
    await tx.cobro.update({ where: { id }, data: { estado: "PENDIENTE", anuladoAt: null, anuladoPorId: null, motivoAnulacion: null } });
    await recalcularCobro(tx, id);
    await bitacora(c.proyectoId, "COBRO", `Cobro reabierto: "${c.descripcion}"`, actor, { cobroId: id }, tx);
    await auditar(actor, "cobro.reabrir", "Cobro", id, undefined, { proyectoId: c.proyectoId, tx });
  });
}

export type NuevoPago = {
  fecha: ISODate;
  medio: MedioPago;
  cuentaId: string;
  notas?: string | null;
  items: Array<{ cobroId: string; monto: string }>;
};

/**
 * Registra un pago total/parcial de uno o varios cobros (RF-COB-03/04/05) y emite el
 * comprobante de pago con numeración correlativa (RF-COB-07).
 */
export async function registrarPago(d: NuevoPago, actor: Actor) {
  if (d.items.length === 0) throw new ErrorNegocio("Seleccioná al menos un cobro.");
  if (new Set(d.items.map((i) => i.cobroId)).size !== d.items.length) throw new ErrorNegocio("Hay cobros repetidos en el pago.");
  const res = await prisma.$transaction(
    async (tx) => {
      // Bloqueo de filas para evitar sobrepagos concurrentes
      const ids = d.items.map((i) => i.cobroId);
      await tx.$queryRaw`SELECT id FROM "Cobro" WHERE id = ANY(${ids}::text[]) FOR UPDATE`;
      const cobros = await tx.cobro.findMany({ where: { id: { in: ids } }, include: { proyecto: { select: { id: true, nombre: true } } } });
      if (cobros.length !== ids.length) throw new ErrorNegocio("Alguno de los cobros ya no existe.");
      const cuenta = await tx.cuenta.findUnique({ where: { id: d.cuentaId } });
      if (!cuenta || !cuenta.activa) throw new ErrorNegocio("La cuenta receptora no es válida.");
      await exigirPeriodoAbierto(d.fecha, tx);

      const necesitaUsd = cobros.some((c) => c.moneda === "USD");
      const cotizacion = necesitaUsd ? await exigirCotizacion(d.fecha, tx) : null;

      const items: Prisma.PagoItemCreateWithoutPagoInput[] = [];
      for (const it of d.items) {
        const c = cobros.find((x) => x.id === it.cobroId)!;
        const monto = new D(it.monto);
        if (c.estado === "ANULADO") throw new ErrorNegocio(`El cobro "${c.descripcion}" está anulado.`);
        if (c.estado === "PAGADO") throw new ErrorNegocio(`El cobro "${c.descripcion}" ya está pagado.`);
        if (!monto.gt(0)) throw new ErrorNegocio(`El importe para "${c.descripcion}" debe ser mayor a cero.`);
        const saldo = dec(c.monto).sub(dec(c.montoPagado));
        if (monto.gt(saldo)) throw new ErrorNegocio(`El importe para "${c.descripcion}" supera el saldo pendiente (${formatMonto(saldo, c.moneda)}).`);
        items.push({
          cobro: { connect: { id: c.id } },
          monto,
          moneda: c.moneda,
          cotizacion: c.moneda === "USD" ? cotizacion : null,
          montoLocal: aLocal(monto, c.moneda, cotizacion),
        });
      }

      const pago = await tx.pago.create({
        data: {
          fecha: aDate(d.fecha),
          medio: d.medio,
          cuentaId: d.cuentaId,
          notas: d.notas ?? null,
          registradoPorId: actor.id!,
          items: { create: items },
        },
        include: { items: true },
      });
      for (const c of cobros) await recalcularCobro(tx, c.id);

      const numero = await siguienteNumero(tx, "COMPROBANTE_PAGO");
      const doc = await tx.documento.create({
        data: { tipo: "COMPROBANTE_PAGO", numero, pagoId: pago.id, emitidoPorId: actor.id, cobros: { create: cobros.map((c) => ({ cobroId: c.id })) } },
      });

      for (const it of pago.items) {
        const c = cobros.find((x) => x.id === it.cobroId)!;
        await bitacora(
          c.proyectoId,
          "PAGO",
          `Pago recibido: ${formatMonto(it.monto, it.moneda)}${it.moneda === "USD" ? ` (cotización ${it.cotizacion?.toFixed(2)} = ${formatMonto(it.montoLocal, "ARS")})` : ""} para "${c.descripcion}" · ${cuenta.nombre} · comprobante N° ${numero}`,
          actor,
          { pagoId: pago.id, cobroId: c.id },
          tx
        );
      }
      await auditar(actor, "pago.registrar", "Pago", pago.id, { numero, cuenta: cuenta.nombre, items: d.items }, { tx });
      return { pago, documento: doc };
    },
    { isolationLevel: "ReadCommitted", timeout: 20_000 }
  );
  return res;
}

export async function anularPago(pagoId: string, motivo: string, actor: Actor) {
  await prisma.$transaction(async (tx) => {
    const p = await tx.pago.findUniqueOrThrow({ where: { id: pagoId }, include: { items: { include: { cobro: true } } } });
    if (p.anulado) throw new ErrorNegocio("El pago ya está anulado.");
    await exigirPeriodoAbierto(p.fecha.toISOString().slice(0, 10), tx);
    await tx.pago.update({ where: { id: pagoId }, data: { anulado: true, anuladoAt: new Date(), anuladoPorId: actor.id } });
    for (const it of p.items) {
      await recalcularCobro(tx, it.cobroId);
      await bitacora(it.cobro.proyectoId, "PAGO", `Pago anulado: ${formatMonto(it.monto, it.moneda)} de "${it.cobro.descripcion}"${motivo ? ` · motivo: ${motivo}` : ""}`, actor, { pagoId }, tx);
    }
    await auditar(actor, "pago.anular", "Pago", pagoId, { motivo }, { tx });
  });
}

/** Recibo de cobro (uno o varios cobros) con numeración correlativa (RF-COB-07). */
export async function emitirRecibo(cobroIds: string[], actor: Actor) {
  if (cobroIds.length === 0) throw new ErrorNegocio("Seleccioná al menos un cobro.");
  return prisma.$transaction(async (tx) => {
    const cobros = await tx.cobro.findMany({ where: { id: { in: cobroIds } }, include: { proyecto: true } });
    if (cobros.length !== cobroIds.length) throw new ErrorNegocio("Alguno de los cobros no existe.");
    if (new Set(cobros.map((c) => c.proyecto.clienteId)).size > 1) throw new ErrorNegocio("Un recibo combinado sólo puede incluir cobros de un mismo cliente.");
    if (cobros.some((c) => c.estado === "ANULADO")) throw new ErrorNegocio("No se pueden incluir cobros anulados.");
    const numero = await siguienteNumero(tx, "RECIBO_COBRO");
    const doc = await tx.documento.create({
      data: { tipo: "RECIBO_COBRO", numero, emitidoPorId: actor.id, cobros: { create: cobroIds.map((cobroId) => ({ cobroId })) } },
    });
    for (const c of cobros) await bitacora(c.proyectoId, "COBRO", `Recibo de cobro N° ${numero} emitido para "${c.descripcion}"`, actor, { documentoId: doc.id }, tx);
    await auditar(actor, "recibo.emitir", "Documento", doc.id, { numero, cobroIds }, { tx });
    return doc;
  });
}

export function saldoCobro(c: { monto: Prisma.Decimal; montoPagado: Prisma.Decimal }) {
  return dec(c.monto).sub(dec(c.montoPagado));
}

/**
 * Costos de servicios trasladables (RF-COS) y renovaciones (RF-REN).
 */
import type { Moneda } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auditar, bitacora, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { D, dec, formatMonto } from "@/lib/dinero";
import { aDate, aISO, hoy, nombrePeriodo, rangoMes, sumarDias, sumarMeses, type ISODate, type Periodo } from "@/lib/fechas";
import { crearCobro } from "@/modules/cobros/servicio";
import { TIPO_RENOVACION } from "@/lib/etiquetas";
import { getConfig } from "@/lib/config";

export async function cargarConsumo(costoId: string, periodo: Periodo, monto: string, actor: Actor) {
  const costo = await prisma.costoServicio.findUniqueOrThrow({ where: { id: costoId } });
  const existente = await prisma.consumoCosto.findUnique({ where: { costoId_periodo: { costoId, periodo } } });
  if (existente?.cobroId) throw new ErrorNegocio("Ese consumo ya fue consolidado en un cobro. Anulá el cobro para corregirlo.");
  await prisma.consumoCosto.upsert({
    where: { costoId_periodo: { costoId, periodo } },
    create: { costoId, periodo, monto, moneda: costo.moneda, cargadoPorId: actor.id },
    update: { monto, cargadoPorId: actor.id },
  });
  await bitacora(costo.proyectoId, "COSTO", `Consumo de "${costo.nombre}" para ${nombrePeriodo(periodo)}: ${formatMonto(monto, costo.moneda)}`, actor);
  await auditar(actor, "costo.consumo", "ConsumoCosto", costoId, { periodo, monto }, { proyectoId: costo.proyectoId });
}

/**
 * Consolida los costos del mes del proyecto en un cobro "Costos de servicios" por moneda
 * de origen (RF-COS-02). Los costos fijos se toman con su importe mensual.
 */
export async function consolidarCostos(proyectoId: string, periodo: Periodo, actor: Actor) {
  const costos = await prisma.costoServicio.findMany({ where: { proyectoId, activo: true }, include: { consumos: { where: { periodo } } } });
  if (costos.length === 0) throw new ErrorNegocio("El proyecto no tiene costos de servicio activos.");
  const faltan = costos.filter((c) => c.modalidad === "VARIABLE" && c.consumos.length === 0);
  if (faltan.length) throw new ErrorNegocio(`Falta cargar el consumo de: ${faltan.map((f) => f.nombre).join(", ")}.`);
  return prisma.$transaction(async (tx) => {
    // Los fijos generan su consumo del período automáticamente
    for (const c of costos.filter((x) => x.modalidad === "FIJO" && x.consumos.length === 0)) {
      if (!c.montoFijo) continue;
      const cons = await tx.consumoCosto.create({ data: { costoId: c.id, periodo, monto: c.montoFijo, moneda: c.moneda, cargadoPorId: actor.id } });
      c.consumos.push(cons);
    }
    const porMoneda = new Map<Moneda, { total: InstanceType<typeof D>; ids: string[]; detalle: string[] }>();
    for (const c of costos) {
      for (const cons of c.consumos) {
        if (cons.cobroId) continue;
        const g = porMoneda.get(cons.moneda) ?? { total: new D(0), ids: [], detalle: [] };
        g.total = g.total.add(dec(cons.monto));
        g.ids.push(cons.id);
        g.detalle.push(c.nombre);
        porMoneda.set(cons.moneda, g);
      }
    }
    if (porMoneda.size === 0) throw new ErrorNegocio("No hay consumos pendientes de consolidar en ese mes.");
    const cobros: string[] = [];
    const venc = sumarDias(rangoMes(periodo).hasta, 10);
    for (const [moneda, g] of porMoneda) {
      if (!g.total.gt(0)) continue;
      const cobro = await crearCobro(
        {
          proyectoId,
          tipo: "COSTOS_SERVICIOS",
          descripcion: `Costos de servicios · ${nombrePeriodo(periodo)} (${g.detalle.join(", ")})`.slice(0, 250),
          monto: g.total.toFixed(2),
          moneda,
          fechaVencimiento: venc,
          periodo,
          claveUnica: `COS:${proyectoId}:${periodo}:${moneda}:${Date.now()}`,
        },
        actor,
        tx
      );
      await tx.consumoCosto.updateMany({ where: { id: { in: g.ids } }, data: { cobroId: cobro.id } });
      cobros.push(cobro.id);
    }
    return cobros;
  });
}

/** Costos variables activos sin consumo cargado en el mes en curso (RF-COS-03). */
export async function costosSinCargar(periodo: Periodo = hoy().slice(0, 7)) {
  return prisma.costoServicio.findMany({
    where: { activo: true, modalidad: "VARIABLE", consumos: { none: { periodo } }, proyecto: { estado: { not: "CERRADO" } } },
    include: { proyecto: { select: { id: true, nombre: true } } },
  });
}

/** Renovaciones próximas a vencer (RF-REN-02). */
export async function renovacionesProximas(dias?: number) {
  const cfg = await getConfig("alertas");
  const limite = sumarDias(hoy(), dias ?? cfg.diasRenovacion);
  return prisma.renovacion.findMany({
    where: { activa: true, vencimiento: { lte: aDate(limite) } },
    include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } },
    orderBy: { vencimiento: "asc" },
  });
}

/** Confirma una renovación: extiende el vencimiento y opcionalmente genera el cobro al cliente. */
export async function confirmarRenovacion(id: string, generarCobro: boolean, montoCobro: string | undefined, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const r = await tx.renovacion.findUniqueOrThrow({ where: { id } });
    const anterior = aISO(r.vencimiento)!;
    const nuevo: ISODate = sumarMeses(anterior, r.periodicidadMeses);
    let cobroId: string | null = null;
    if (generarCobro) {
      const monto = montoCobro ?? r.costo?.toString();
      if (!monto || !new D(monto).gt(0)) throw new ErrorNegocio("Indicá el monto a cobrar al cliente.");
      const c = await crearCobro(
        {
          proyectoId: r.proyectoId,
          tipo: "RENOVACION",
          descripcion: `Renovación ${TIPO_RENOVACION[r.tipo]}: ${r.descripcion} (hasta ${nuevo.split("-").reverse().join("/")})`,
          monto,
          moneda: r.moneda,
          fechaVencimiento: anterior < hoy() ? sumarDias(hoy(), 7) : anterior,
          renovacionId: r.id,
          claveUnica: `REN:${r.id}:${nuevo}`,
        },
        actor,
        tx
      );
      cobroId = c.id;
    }
    await tx.renovacion.update({ where: { id }, data: { vencimiento: aDate(nuevo) } });
    await tx.renovacionHistorial.create({ data: { renovacionId: id, vencimientoAnterior: aDate(anterior), vencimientoNuevo: aDate(nuevo), cobroId, usuarioId: actor.id } });
    await bitacora(r.proyectoId, "RENOVACION", `Renovación confirmada: ${TIPO_RENOVACION[r.tipo]} "${r.descripcion}" vence ahora el ${nuevo.split("-").reverse().join("/")}${cobroId ? " · cobro generado" : ""}`, actor, { renovacionId: id, cobroId }, tx);
    await auditar(actor, "renovacion.confirmar", "Renovacion", id, { anterior, nuevo, cobroId }, { proyectoId: r.proyectoId, tx });
    return { nuevo, cobroId };
  });
}

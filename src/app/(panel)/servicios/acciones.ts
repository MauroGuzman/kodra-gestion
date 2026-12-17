"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { auditar, bitacora } from "@/lib/auditoria";
import { ctxSocio, ejecutar, ErrorNegocio, obj, zBool, zEntero, zFecha, zImporte, zImporteOpc, zMoneda, zPeriodo, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { aDate } from "@/lib/fechas";
import { cargarConsumo, confirmarRenovacion, consolidarCostos } from "@/modules/servicios/servicio";
import { CATEGORIA_COSTO, TIPO_RENOVACION } from "@/lib/etiquetas";

function refrescar(proyectoId?: string) {
  revalidatePath("/servicios");
  revalidatePath("/");
  if (proyectoId) revalidatePath(`/proyectos/${proyectoId}`);
}

export async function guardarCosto(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z
      .object({
        proyectoId: z.string(),
        nombre: zTexto(120),
        proveedor: zTextoOpc(120),
        categoria: z.enum(Object.keys(CATEGORIA_COSTO) as [keyof typeof CATEGORIA_COSTO]),
        modalidad: z.enum(["FIJO", "VARIABLE"]),
        montoFijo: zImporteOpc,
        moneda: zMoneda,
        activo: zBool,
        notas: zTextoOpc(1000),
      })
      .parse(obj(fd));
    if (d.modalidad === "FIJO" && !d.montoFijo) throw new ErrorNegocio("Los costos fijos necesitan su importe mensual.", { montoFijo: "Obligatorio para costos fijos" });
    const id = String(fd.get("id") ?? "");
    const r = id ? await prisma.costoServicio.update({ where: { id }, data: d }) : await prisma.costoServicio.create({ data: d });
    await bitacora(d.proyectoId, "COSTO", `Costo de servicio ${id ? "actualizado" : "agregado"}: ${d.nombre} (${d.modalidad === "FIJO" ? "fijo" : "variable"})`, c.actor);
    await auditar(c.actor, id ? "costo.editar" : "costo.crear", "CostoServicio", r.id, d, { proyectoId: d.proyectoId });
    refrescar(d.proyectoId);
    return { mensaje: "Costo guardado." };
  });
}

export async function accionConsumo(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ costoId: z.string(), periodo: zPeriodo, monto: zImporte({ permitirCero: true }) }).parse(obj(fd));
    await cargarConsumo(d.costoId, d.periodo, d.monto, c.actor);
    refrescar();
    return { mensaje: "Consumo cargado." };
  });
}

export async function accionConsolidar(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ proyectoId: z.string(), periodo: zPeriodo }).parse(obj(fd));
    const cobros = await consolidarCostos(d.proyectoId, d.periodo, c.actor);
    refrescar(d.proyectoId);
    revalidatePath("/cobros");
    return { mensaje: `Se generaron ${cobros.length} cobro(s) de "costos de servicios".` };
  });
}

export async function guardarRenovacion(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z
      .object({
        proyectoId: z.string(),
        tipo: z.enum(Object.keys(TIPO_RENOVACION) as [keyof typeof TIPO_RENOVACION]),
        descripcion: zTexto(200),
        proveedor: zTextoOpc(120),
        vencimiento: zFecha,
        costo: zImporteOpc,
        moneda: zMoneda,
        renovacionAutomatica: zBool,
        trasladarACliente: zBool,
        periodicidadMeses: zEntero(1, 120),
        activa: zBool,
      })
      .parse(obj(fd));
    const data = { ...d, vencimiento: aDate(d.vencimiento), costo: d.costo ?? null };
    const id = String(fd.get("id") ?? "");
    const r = id ? await prisma.renovacion.update({ where: { id }, data }) : await prisma.renovacion.create({ data });
    await bitacora(d.proyectoId, "RENOVACION", `Renovación ${id ? "actualizada" : "registrada"}: ${TIPO_RENOVACION[d.tipo]} "${d.descripcion}" vence ${d.vencimiento.split("-").reverse().join("/")}`, c.actor);
    await auditar(c.actor, id ? "renovacion.editar" : "renovacion.crear", "Renovacion", r.id, d, { proyectoId: d.proyectoId });
    refrescar(d.proyectoId);
    return { mensaje: "Renovación guardada." };
  });
}

export async function accionConfirmarRenovacion(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), generarCobro: zBool, monto: zImporteOpc }).parse(obj(fd));
    const r = await confirmarRenovacion(d.id, d.generarCobro, d.monto, c.actor);
    refrescar();
    revalidatePath("/cobros");
    return { mensaje: `Renovación confirmada. Nuevo vencimiento: ${r.nuevo.split("-").reverse().join("/")}${r.cobroId ? " · cobro generado" : ""}.` };
  });
}

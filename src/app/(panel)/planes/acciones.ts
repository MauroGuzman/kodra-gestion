"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { ctxSocio, ejecutar, obj, zBool, zEntero, zFecha, zImporte, zMoneda, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { actualizarTarifa, finalizarSuscripcion, generarMensualidades, marcarRevisada, suscribir } from "@/modules/planes/servicio";

export async function guardarPlan(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ nombre: zTexto(100), alcance: zTexto(3000), precio: zImporte(), moneda: zMoneda, activo: zBool }).parse(obj(fd));
    const id = String(fd.get("id") ?? "");
    const p = id ? await prisma.plan.update({ where: { id }, data: d }) : await prisma.plan.create({ data: d });
    await auditar(c.actor, id ? "plan.editar" : "plan.crear", "Plan", p.id, d);
    revalidatePath("/planes");
    return { mensaje: "Plan guardado." };
  });
}

export async function accionSuscribir(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ proyectoId: z.string(), planId: z.string().min(1, "Elegí un plan"), tarifa: zImporte(), moneda: zMoneda, diaCobro: zEntero(1, 28), fechaInicio: zFecha }).parse(obj(fd));
    await suscribir(d, c.actor);
    revalidatePath(`/proyectos/${d.proyectoId}`);
    return { mensaje: "Suscripción creada." };
  });
}

export async function accionTarifa(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), tarifa: zImporte(), vigenteDesde: zFecha, motivo: zTextoOpc(300) }).parse(obj(fd));
    await actualizarTarifa(d.id, d.tarifa, d.vigenteDesde, d.motivo, c.actor);
    revalidatePath("/planes");
    return { mensaje: "Tarifa actualizada." };
  });
}

export async function accionRevisada(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await marcarRevisada(String(fd.get("id")), c.actor);
    revalidatePath("/planes");
  });
}

export async function accionFinalizar(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), fechaFin: zFecha }).parse(obj(fd));
    await finalizarSuscripcion(d.id, d.fechaFin, c.actor);
    revalidatePath("/planes");
  });
}

/** RF-PLA-03: acción manual bajo demanda. */
export async function accionGenerarMensualidades(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const proyectoId = String(fd.get("proyectoId") ?? "") || undefined;
    const r = await generarMensualidades(c.actor, { proyectoId });
    revalidatePath("/cobros");
    revalidatePath("/planes");
    return { mensaje: r.length ? `Se generaron ${r.length} mensualidad(es).` : "No había mensualidades nuevas para generar (no se duplican las existentes)." };
  });
}

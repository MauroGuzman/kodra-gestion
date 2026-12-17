"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxPanel, ejecutar, exigirProyecto, zTexto, ErrorNegocio, type EstadoAccion } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { auditar, bitacora } from "@/lib/auditoria";

/** RF-CHK-01: marcar / desmarcar ítems (con autor y fecha). */
export async function marcarItem(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const item = await prisma.checklistItem.findUniqueOrThrow({ where: { id: String(fd.get("id")) }, include: { checklist: true } });
    await exigirProyecto(c, item.checklist.proyectoId);
    const completado = fd.get("completado") === "1";
    await prisma.checklistItem.update({
      where: { id: item.id },
      data: completado ? { completado: true, completadoAt: new Date(), completadoPorId: c.actor.id } : { completado: false, completadoAt: null, completadoPorId: null },
    });
    const items = await prisma.checklistItem.findMany({ where: { checklistId: item.checklistId }, select: { completado: true } });
    if (completado && items.every((i) => i.completado)) await bitacora(item.checklist.proyectoId, "CHECKLIST", `Checklist "${item.checklist.nombre}" completado al 100 %`, c.actor);
    await auditar(c.actor, completado ? "checklist.marcar" : "checklist.desmarcar", "ChecklistItem", item.id, { texto: item.texto }, { proyectoId: item.checklist.proyectoId });
    revalidatePath(`/proyectos/${item.checklist.proyectoId}`);
    revalidatePath("/proyectos");
  });
}

export async function agregarItem(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const cl = await prisma.checklist.findUniqueOrThrow({ where: { id: String(fd.get("checklistId")) } });
    await exigirProyecto(c, cl.proyectoId);
    const texto = zTexto(300).parse(fd.get("texto"));
    const max = await prisma.checklistItem.aggregate({ where: { checklistId: cl.id }, _max: { orden: true } });
    await prisma.checklistItem.create({ data: { checklistId: cl.id, texto, orden: (max._max.orden ?? 0) + 1 } });
    revalidatePath(`/proyectos/${cl.proyectoId}`);
    return { datos: { mantenerAbierto: true } };
  });
}

export async function borrarItem(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const item = await prisma.checklistItem.findUniqueOrThrow({ where: { id: String(fd.get("id")) }, include: { checklist: true } });
    await exigirProyecto(c, item.checklist.proyectoId);
    await prisma.checklistItem.delete({ where: { id: item.id } });
    revalidatePath(`/proyectos/${item.checklist.proyectoId}`);
  });
}

/** Aplica una plantilla al proyecto (o crea un checklist vacío). */
export async function crearChecklist(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const proyectoId = String(fd.get("proyectoId"));
    await exigirProyecto(c, proyectoId);
    const plantillaId = String(fd.get("plantillaId") ?? "");
    if (plantillaId) {
      const p = await prisma.plantillaChecklist.findUniqueOrThrow({ where: { id: plantillaId }, include: { items: { orderBy: { orden: "asc" } } } });
      await prisma.checklist.create({ data: { proyectoId, nombre: p.nombre, fase: p.fase, plantillaId: p.id, items: { create: p.items.map((i) => ({ texto: i.texto, orden: i.orden })) } } });
      await bitacora(proyectoId, "CHECKLIST", `Checklist "${p.nombre}" aplicado desde plantilla`, c.actor);
    } else {
      const d = z.object({ nombre: zTexto(120), fase: z.enum(["INICIO", "ENTREGA"]) }).parse({ nombre: fd.get("nombre"), fase: fd.get("fase") });
      await prisma.checklist.create({ data: { proyectoId, ...d } });
      await bitacora(proyectoId, "CHECKLIST", `Checklist "${d.nombre}" creado`, c.actor);
    }
    revalidatePath(`/proyectos/${proyectoId}`);
  });
}

export async function borrarChecklist(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    if (c.s.usuario.rol !== "SOCIO") throw new ErrorNegocio("Sólo un socio puede eliminar un checklist.");
    const cl = await prisma.checklist.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
    await prisma.checklist.delete({ where: { id: cl.id } });
    await bitacora(cl.proyectoId, "CHECKLIST", `Checklist "${cl.nombre}" eliminado`, c.actor);
    await auditar(c.actor, "checklist.eliminar", "Checklist", cl.id, { nombre: cl.nombre }, { proyectoId: cl.proyectoId });
    revalidatePath(`/proyectos/${cl.proyectoId}`);
  });
}

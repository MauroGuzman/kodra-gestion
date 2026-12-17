"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxPanel, ejecutar, exigirProyecto, obj, zTexto, zTextoOpc, zUrl, type EstadoAccion } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { extraerFavicon } from "@/modules/assets/servicio";

const TIPOS = ["PRODUCCION", "STAGING", "REPOSITORIO", "HOSTING", "DISENO", "DOCUMENTACION", "ANALITICA", "OTRO"] as const;
const zEnlace = z.object({ tipo: z.enum(TIPOS), titulo: zTexto(150), url: zUrl, notas: zTextoOpc(1000) });

/** Descarga de favicon en segundo plano de la petición: si falla, el enlace queda igual (RF-ENL-02). */
async function intentarFavicon(enlaceId: string, url: string, userId: string | null) {
  try {
    const a = await extraerFavicon(url, userId);
    await prisma.enlace.update({ where: { id: enlaceId }, data: { faviconId: a.id } });
    return true;
  } catch {
    return false;
  }
}

export async function guardarEnlace(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const proyectoId = String(fd.get("proyectoId"));
    await exigirProyecto(c, proyectoId);
    const d = zEnlace.parse(obj(fd));
    const id = String(fd.get("id") ?? "");
    const previo = id ? await prisma.enlace.findUniqueOrThrow({ where: { id, proyectoId } }) : null;
    const e = previo ? await prisma.enlace.update({ where: { id: previo.id }, data: d }) : await prisma.enlace.create({ data: { ...d, proyectoId } });
    let favicon = true;
    if (!previo || previo.url !== d.url || !previo.faviconId) favicon = await intentarFavicon(e.id, d.url, c.actor.id);
    await auditar(c.actor, previo ? "enlace.editar" : "enlace.crear", "Enlace", e.id, { titulo: d.titulo, url: d.url }, { proyectoId });
    revalidatePath(`/proyectos/${proyectoId}`);
    revalidatePath("/enlaces");
    return { mensaje: favicon ? "Enlace guardado." : "Enlace guardado (no se pudo descargar el ícono del sitio)." };
  });
}

export async function borrarEnlace(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const e = await prisma.enlace.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
    await exigirProyecto(c, e.proyectoId);
    await prisma.enlace.delete({ where: { id: e.id } });
    await auditar(c.actor, "enlace.eliminar", "Enlace", e.id, { titulo: e.titulo, url: e.url }, { proyectoId: e.proyectoId });
    revalidatePath(`/proyectos/${e.proyectoId}`);
    revalidatePath("/enlaces");
  });
}

export async function refrescarFavicon(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const e = await prisma.enlace.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
    await exigirProyecto(c, e.proyectoId);
    const ok = await intentarFavicon(e.id, e.url, c.actor.id);
    revalidatePath("/enlaces");
    revalidatePath(`/proyectos/${e.proyectoId}`);
    return ok ? { mensaje: "Ícono actualizado." } : { error: "No se pudo obtener el ícono del sitio." };
  });
}

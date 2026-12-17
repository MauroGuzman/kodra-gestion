"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxPanel, ejecutar, exigirProyecto, obj, zEntero, zTexto, zTextoOpc, zUrl, ErrorNegocio, type EstadoAccion } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { auditar, bitacora } from "@/lib/auditoria";
import { getConfig } from "@/lib/config";
import { validarUrlPublica } from "@/lib/red";
import { chequearMonitor } from "@/modules/monitoreo/servicio";
import { ESTADO_MONITOR } from "@/lib/etiquetas";

const zMonitor = z.object({
  nombre: zTexto(120),
  url: zUrl,
  intervaloMinutos: zEntero(1, 1440),
  textoEsperado: zTextoOpc(200),
  umbralFallos: zEntero(1, 20).optional(),
});

function revalidar(proyectoId: string) {
  revalidatePath("/monitoreo");
  revalidatePath(`/proyectos/${proyectoId}`);
}

export async function guardarMonitor(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const proyectoId = String(fd.get("proyectoId"));
    await exigirProyecto(c, proyectoId);
    const d = zMonitor.parse(obj(fd));
    try {
      await validarUrlPublica(d.url);
    } catch (e) {
      throw new ErrorNegocio(e instanceof Error ? e.message : "URL no permitida");
    }
    const umbralFallos = d.umbralFallos ?? (await getConfig("monitoreo")).umbralFallos;
    const id = String(fd.get("id") ?? "");
    if (id) {
      await prisma.monitor.update({ where: { id, proyectoId }, data: { ...d, umbralFallos, proximoChequeo: new Date() } });
    } else {
      const m = await prisma.monitor.create({ data: { ...d, umbralFallos, proyectoId } });
      await bitacora(proyectoId, "SISTEMA", `Monitor "${d.nombre}" creado (${d.url}, cada ${d.intervaloMinutos} min)`, c.actor);
      await chequearMonitor(m.id, c.actor).catch(() => null);
    }
    await auditar(c.actor, id ? "monitor.editar" : "monitor.crear", "Monitor", id || null, d, { proyectoId });
    revalidar(proyectoId);
    return { mensaje: "Monitor guardado." };
  });
}

async function monitorDe(fd: FormData) {
  const c = await ctxPanel();
  const m = await prisma.monitor.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  await exigirProyecto(c, m.proyectoId);
  return { c, m };
}

export async function chequearAhora(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const { c, m } = await monitorDe(fd);
    const r = await chequearMonitor(m.id, c.actor);
    revalidar(m.proyectoId);
    return r.ok
      ? { mensaje: `En línea · HTTP ${r.httpStatus} · ${r.latenciaMs} ms` }
      : { error: `${ESTADO_MONITOR[r.estado]}: ${r.error ?? "sin respuesta"}` };
  });
}

export async function pausarMonitor(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const { c, m } = await monitorDe(fd);
    const pausar = fd.get("pausar") === "1";
    await prisma.monitor.update({ where: { id: m.id }, data: pausar ? { pausado: true } : { pausado: false, proximoChequeo: new Date(), fallosConsecutivos: 0 } });
    await bitacora(m.proyectoId, "SISTEMA", `Monitor "${m.nombre}" ${pausar ? "pausado" : "reanudado"}`, c.actor);
    await auditar(c.actor, pausar ? "monitor.pausar" : "monitor.reanudar", "Monitor", m.id, undefined, { proyectoId: m.proyectoId });
    revalidar(m.proyectoId);
  });
}

export async function borrarMonitor(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const { c, m } = await monitorDe(fd);
    await prisma.monitor.delete({ where: { id: m.id } });
    await bitacora(m.proyectoId, "SISTEMA", `Monitor "${m.nombre}" eliminado`, c.actor);
    await auditar(c.actor, "monitor.eliminar", "Monitor", m.id, { nombre: m.nombre, url: m.url }, { proyectoId: m.proyectoId });
    revalidar(m.proyectoId);
  });
}

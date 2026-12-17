"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxPanel, ejecutar, exigirProyecto, obj, zBool, zFecha, zTexto, zTextoOpc, ErrorNegocio, type EstadoAccion } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { aDate, aISO, diffDias, sumarDias } from "@/lib/fechas";
import { puedeEditarTarea } from "@/modules/tareas/servicio";

const zTarea = z
  .object({
    titulo: zTexto(200),
    proyectoId: zTextoOpc(40),
    responsableId: z.string().min(1, "Elegí un responsable"),
    fechaDesde: zFecha,
    fechaHasta: zFecha,
    horasDiarias: z.preprocess((v) => (typeof v === "string" ? Number(v.replace(",", ".")) : v), z.number({ invalid_type_error: "Indicá las horas" }).min(0.25, "Mínimo 0,25 h").max(24, "Máximo 24 h")),
    horaInicio: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (HH:mm)").optional()),
    incluyeFinDeSemana: zBool,
    notas: zTextoOpc(2000),
  })
  .refine((d) => d.fechaHasta >= d.fechaDesde, { message: "La fecha de fin no puede ser anterior al inicio", path: ["fechaHasta"] })
  .refine((d) => diffDias(d.fechaDesde, d.fechaHasta) <= 366, { message: "El rango no puede superar un año", path: ["fechaHasta"] })
  .refine((d) => !d.horaInicio || Number(d.horaInicio.slice(0, 2)) + Number(d.horaInicio.slice(3)) / 60 + d.horasDiarias <= 24, { message: "El bloque termina después de medianoche", path: ["horasDiarias"] });

export async function guardarTarea(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const d = zTarea.parse(obj(fd));
    const socio = c.s.usuario.rol === "SOCIO";
    if (d.proyectoId) await exigirProyecto(c, d.proyectoId);
    else if (!socio) throw new ErrorNegocio("Las tareas internas de Kodra sólo las cargan los socios. Elegí un proyecto.");
    if (!socio && d.responsableId !== c.s.usuario.id) throw new ErrorNegocio("Sólo podés asignarte tareas a vos mismo.");
    const resp = await prisma.user.findFirst({ where: { id: d.responsableId, activo: true, rol: { in: ["SOCIO", "COLABORADOR"] } } });
    if (!resp) throw new ErrorNegocio("Responsable inválido.");
    const data = {
      titulo: d.titulo,
      proyectoId: d.proyectoId ?? null,
      responsableId: d.responsableId,
      fechaDesde: aDate(d.fechaDesde),
      fechaHasta: aDate(d.fechaHasta),
      horasDiarias: d.horasDiarias,
      horaInicio: d.horaInicio ?? null,
      incluyeFinDeSemana: d.incluyeFinDeSemana,
      notas: d.notas ?? null,
    };
    const id = String(fd.get("id") ?? "");
    if (id) {
      const t = await prisma.tarea.findUniqueOrThrow({ where: { id } });
      if (!(await puedeEditarTarea(c.s, t))) throw new ErrorNegocio("No podés editar esta tarea.");
      await prisma.tarea.update({ where: { id }, data });
    } else {
      await prisma.tarea.create({ data: { ...data, creadoPorId: c.actor.id } });
    }
    await auditar(c.actor, id ? "tarea.editar" : "tarea.crear", "Tarea", id || null, { titulo: d.titulo, responsableId: d.responsableId }, { proyectoId: d.proyectoId ?? null });
    revalidatePath("/tareas");
    return { mensaje: "Tarea guardada." };
  });
}

async function tareaEditable(fd: FormData) {
  const c = await ctxPanel();
  const t = await prisma.tarea.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  if (!(await puedeEditarTarea(c.s, t))) throw new ErrorNegocio("No podés modificar esta tarea.");
  return { c, t };
}

export async function completarTarea(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const { c, t } = await tareaEditable(fd);
    const completada = !t.completada;
    await prisma.tarea.update({ where: { id: t.id }, data: { completada, completadaAt: completada ? new Date() : null } });
    await auditar(c.actor, completada ? "tarea.completar" : "tarea.reabrir", "Tarea", t.id, { titulo: t.titulo }, { proyectoId: t.proyectoId });
    revalidatePath("/tareas");
  });
}

/** RF-TAR-07: duplica la tarea desplazada 7 días (misma duración, sin completar). */
export async function duplicarTarea(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const { c, t } = await tareaEditable(fd);
    const n = await prisma.tarea.create({
      data: {
        titulo: t.titulo,
        proyectoId: t.proyectoId,
        responsableId: t.responsableId,
        fechaDesde: aDate(sumarDias(aISO(t.fechaDesde)!, 7)),
        fechaHasta: aDate(sumarDias(aISO(t.fechaHasta)!, 7)),
        horasDiarias: t.horasDiarias,
        horaInicio: t.horaInicio,
        incluyeFinDeSemana: t.incluyeFinDeSemana,
        notas: t.notas,
        creadoPorId: c.actor.id,
      },
    });
    await auditar(c.actor, "tarea.duplicar", "Tarea", n.id, { origen: t.id, titulo: t.titulo }, { proyectoId: t.proyectoId });
    revalidatePath("/tareas");
    return { mensaje: "Tarea duplicada en la semana siguiente." };
  });
}

export async function borrarTarea(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const { c, t } = await tareaEditable(fd);
    await prisma.tarea.delete({ where: { id: t.id } });
    await auditar(c.actor, "tarea.eliminar", "Tarea", t.id, { titulo: t.titulo }, { proyectoId: t.proyectoId });
    revalidatePath("/tareas");
  });
}

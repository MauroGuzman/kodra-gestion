/**
 * Proyectos (RF-PRO): alta/edición, estados con bitácora, colaboradores,
 * credenciales (sólo referencias), logo y clave secreta por proyecto.
 */
import type { EstadoProyecto, FaseChecklist, Moneda, Prisma, TipoProyecto } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { auditar, bitacora, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { cifrar, tokenAleatorio } from "@/lib/cripto";
import { aDate } from "@/lib/fechas";
import { ESTADO_PROYECTO } from "@/lib/etiquetas";

export type DatosProyecto = {
  clienteId: string;
  nombre: string;
  tipo: TipoProyecto;
  stack: string[];
  fechaInicio?: string;
  fechaEntrega?: string;
  montoDesarrollo?: string;
  moneda: Moneda;
  socioReferenteId?: string;
  color: string;
  notasInternas?: string;
  publicable: boolean;
  destacado: boolean;
  descripcionPublica?: string;
  urlPublica?: string;
};

function mapear(d: DatosProyecto): Omit<Prisma.ProyectoUncheckedCreateInput, "estado"> {
  return {
    clienteId: d.clienteId,
    nombre: d.nombre,
    tipo: d.tipo,
    stack: d.stack,
    fechaInicio: d.fechaInicio ? aDate(d.fechaInicio) : null,
    fechaEntrega: d.fechaEntrega ? aDate(d.fechaEntrega) : null,
    montoDesarrollo: d.montoDesarrollo ?? null,
    moneda: d.moneda,
    socioReferenteId: d.socioReferenteId || null,
    color: d.color,
    notasInternas: d.notasInternas ?? null,
    publicable: d.publicable,
    destacado: d.destacado,
    descripcionPublica: d.descripcionPublica ?? null,
    urlPublica: d.urlPublica ?? null,
  };
}

/** Aplica la plantilla de checklist por defecto de la fase (RF-CHK-02). */
export async function aplicarPlantillaDefecto(proyectoId: string, fase: FaseChecklist, actor: Actor, tx: Tx = prisma) {
  const ya = await tx.checklist.count({ where: { proyectoId, fase } });
  if (ya) return;
  const plantillas = await tx.plantillaChecklist.findMany({ where: { fase, porDefecto: true }, include: { items: { orderBy: { orden: "asc" } } } });
  for (const p of plantillas) {
    await tx.checklist.create({
      data: { proyectoId, nombre: p.nombre, fase, plantillaId: p.id, items: { create: p.items.map((i) => ({ texto: i.texto, orden: i.orden })) } },
    });
    await bitacora(proyectoId, "CHECKLIST", `Checklist "${p.nombre}" aplicado automáticamente`, actor, undefined, tx);
  }
}

export async function crearProyecto(d: DatosProyecto, estado: EstadoProyecto, colaboradores: string[], logoId: string | null, actor: Actor) {
  const p = await prisma.$transaction(async (tx) => {
    const max = await tx.proyecto.aggregate({ where: { estado }, _max: { ordenKanban: true } });
    const p = await tx.proyecto.create({
      data: {
        ...mapear(d),
        estado,
        ordenKanban: (max._max.ordenKanban ?? 0) + 1,
        logoId,
        logoOrigen: logoId ? "MANUAL" : null,
        secretoEnc: cifrar(tokenAleatorio(32)),
        secretoRotadoAt: new Date(),
        secretoRotadoPorId: actor.id,
        creadoPorId: actor.id,
        colaboradores: { create: colaboradores.map((userId) => ({ userId })) },
      },
    });
    await bitacora(p.id, "ESTADO", `Proyecto creado en estado "${ESTADO_PROYECTO[estado]}"`, actor, undefined, tx);
    await aplicarPlantillaDefecto(p.id, "INICIO", actor, tx);
    if (estado === "ENTREGADO" || estado === "EN_MANTENIMIENTO") await aplicarPlantillaDefecto(p.id, "ENTREGA", actor, tx);
    return p;
  });
  await auditar(actor, "proyecto.crear", "Proyecto", p.id, { nombre: p.nombre, clienteId: p.clienteId }, { proyectoId: p.id });
  return p;
}

export async function actualizarProyecto(id: string, d: DatosProyecto, colaboradores: string[], logo: { id: string | null } | undefined, actor: Actor) {
  const antes = await prisma.proyecto.findUniqueOrThrow({ where: { id }, include: { colaboradores: true } });
  await prisma.$transaction(async (tx) => {
    await tx.proyecto.update({
      where: { id },
      data: { ...mapear(d), ...(logo ? { logoId: logo.id, logoOrigen: logo.id ? "MANUAL" : null } : {}) },
    });
    const antesIds = antes.colaboradores.map((c) => c.userId).sort();
    const nuevos = [...new Set(colaboradores)].sort();
    if (antesIds.join() !== nuevos.join()) {
      await tx.proyectoColaborador.deleteMany({ where: { proyectoId: id, userId: { notIn: nuevos } } });
      for (const u of nuevos) if (!antesIds.includes(u)) await tx.proyectoColaborador.create({ data: { proyectoId: id, userId: u } });
      const nombres = await tx.user.findMany({ where: { id: { in: nuevos } }, select: { nombre: true } });
      await bitacora(id, "SISTEMA", `Colaboradores asignados: ${nombres.map((n) => n.nombre).join(", ") || "ninguno"}`, actor, undefined, tx);
    }
    if ((antes.socioReferenteId ?? "") !== (d.socioReferenteId ?? "")) {
      const ref = d.socioReferenteId ? await tx.user.findUnique({ where: { id: d.socioReferenteId }, select: { nombre: true } }) : null;
      await bitacora(id, "SISTEMA", `Socio referente: ${ref?.nombre ?? "sin asignar"}`, actor, undefined, tx);
    }
  });
  await auditar(actor, "proyecto.editar", "Proyecto", id, { nombre: d.nombre }, { proyectoId: id });
}

/** Cambio de estado (kanban o ficha) con bitácora y checklist de entrega automático. */
export async function cambiarEstadoProyecto(id: string, estado: EstadoProyecto, actor: Actor, orden?: number) {
  const p = await prisma.proyecto.findUniqueOrThrow({ where: { id } });
  if (p.estado === estado && orden === undefined) return;
  await prisma.$transaction(async (tx) => {
    let ordenFinal = orden;
    if (ordenFinal === undefined) {
      const max = await tx.proyecto.aggregate({ where: { estado }, _max: { ordenKanban: true } });
      ordenFinal = (max._max.ordenKanban ?? 0) + 1;
    }
    await tx.proyecto.update({ where: { id }, data: { estado, ordenKanban: ordenFinal } });
    if (p.estado !== estado) {
      await bitacora(id, "ESTADO", `Estado: "${ESTADO_PROYECTO[p.estado]}" → "${ESTADO_PROYECTO[estado]}"`, actor, { de: p.estado, a: estado }, tx);
      if (estado === "ENTREGADO" || estado === "EN_MANTENIMIENTO") await aplicarPlantillaDefecto(id, "ENTREGA", actor, tx);
    }
  });
  if (p.estado !== estado) await auditar(actor, "proyecto.estado", "Proyecto", id, { de: p.estado, a: estado }, { proyectoId: id });
}

/** Reordena una columna del kanban tras soltar una tarjeta. */
export async function reordenarKanban(estado: EstadoProyecto, ids: string[], movidoId: string, actor: Actor) {
  const movido = await prisma.proyecto.findUniqueOrThrow({ where: { id: movidoId } });
  if (movido.estado !== estado) await cambiarEstadoProyecto(movidoId, estado, actor, ids.indexOf(movidoId) + 1);
  await prisma.$transaction(ids.map((id, i) => prisma.proyecto.update({ where: { id }, data: { ordenKanban: i + 1 } })));
}

export async function eliminarProyecto(id: string, actor: Actor) {
  const [cobros, movs, cambios, suscripciones, costos, renovaciones] = await Promise.all([
    prisma.cobro.count({ where: { proyectoId: id } }),
    prisma.movimientoFinanciero.count({ where: { proyectoId: id } }),
    prisma.pedidoCambio.count({ where: { proyectoId: id } }),
    prisma.suscripcion.count({ where: { proyectoId: id } }),
    prisma.costoServicio.count({ where: { proyectoId: id } }),
    prisma.renovacion.count({ where: { proyectoId: id } }),
  ]);
  const m: string[] = [];
  if (cobros) m.push(`${cobros} cobro(s)`);
  if (movs) m.push(`${movs} movimiento(s) financiero(s)`);
  if (cambios) m.push(`${cambios} presupuesto(s)`);
  if (suscripciones) m.push(`${suscripciones} plan(es)`);
  if (costos) m.push(`${costos} costo(s) de servicio`);
  if (renovaciones) m.push(`${renovaciones} renovación(es)`);
  if (m.length) throw new ErrorNegocio(`No se puede eliminar: el proyecto tiene ${m.join(", ")}. Pasalo a "Cerrado" para conservar el historial.`);
  const p = await prisma.proyecto.delete({ where: { id } });
  await auditar(actor, "proyecto.eliminar", "Proyecto", id, { nombre: p.nombre });
}

/** Rotación de la clave secreta del proyecto (RF-SSO-03): registra qué socio la rotó. */
export async function rotarSecreto(id: string, actor: Actor) {
  const secreto = tokenAleatorio(32);
  await prisma.proyecto.update({ where: { id }, data: { secretoEnc: cifrar(secreto), secretoRotadoAt: new Date(), secretoRotadoPorId: actor.id } });
  await bitacora(id, "SSO", "Clave secreta del proyecto rotada (los pases y tokens firmados con la clave anterior dejan de ser válidos)", actor);
  await auditar(actor, "proyecto.secreto.rotar", "Proyecto", id, undefined, { proyectoId: id });
  return secreto;
}

/**
 * Auditoría (RF-GEN-05) y bitácora de proyecto (RF-PRO-07).
 * Toda acción crítica pasa por aquí con el actor que la ejecutó.
 */
import type { Prisma, TipoBitacora, ActorTipo } from "@prisma/client";
import { prisma, type Tx } from "./db";

export type Actor = {
  tipo: ActorTipo;
  id: string | null;
  nombre: string;
  apiKeyId?: string | null;
  ip?: string | null;
};

export const ACTOR_SISTEMA: Actor = { tipo: "SISTEMA", id: null, nombre: "Sistema (proceso automático)" };

export async function auditar(
  actor: Actor,
  accion: string,
  entidad: string,
  entidadId?: string | null,
  datos?: Prisma.InputJsonValue,
  opts?: { proyectoId?: string | null; tx?: Tx }
) {
  const db = opts?.tx ?? prisma;
  await db.auditLog.create({
    data: {
      actorTipo: actor.tipo,
      actorId: actor.tipo === "USUARIO" || actor.tipo === "SSO" ? actor.id : null,
      actorNombre: actor.nombre,
      apiKeyId: actor.apiKeyId ?? null,
      accion,
      entidad,
      entidadId: entidadId ?? null,
      proyectoId: opts?.proyectoId ?? null,
      datos: datos ?? undefined,
      ip: actor.ip ?? null,
    },
  });
}

export async function bitacora(
  proyectoId: string,
  tipo: TipoBitacora,
  mensaje: string,
  actor: Actor,
  datos?: Prisma.InputJsonValue,
  tx?: Tx
) {
  const db = tx ?? prisma;
  await db.bitacoraProyecto.create({
    data: {
      proyectoId,
      tipo,
      mensaje,
      datos: datos ?? undefined,
      autorId: actor.tipo === "USUARIO" ? actor.id : null,
      autorNombre: actor.nombre,
    },
  });
}

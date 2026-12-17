/** API Keys de finanzas (RF-API-04/05): el secreto se muestra una vez y sólo se guarda su hash. */
import type { PermisoApiKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sha256, tokenAleatorio } from "@/lib/cripto";
import { auditar, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";

export const PREFIJO_KEY = "kodra_fin_";

export async function crearApiKey(nombre: string, permiso: PermisoApiKey, actor: Actor) {
  const prefijo = tokenAleatorio(6).replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).padEnd(8, "x");
  const secreto = `${PREFIJO_KEY}${prefijo}_${tokenAleatorio(32).replace(/[^a-zA-Z0-9]/g, "")}`;
  const k = await prisma.apiKeyFinanzas.create({ data: { nombre, permiso, prefijo, hash: sha256(secreto), creadaPorId: actor.id! } });
  await auditar(actor, "apikey.crear", "ApiKeyFinanzas", k.id, { nombre, permiso, prefijo });
  return { key: k, secreto };
}

export async function revocarApiKey(id: string, actor: Actor) {
  const k = await prisma.apiKeyFinanzas.findUniqueOrThrow({ where: { id } });
  if (k.revocadaAt) throw new ErrorNegocio("La API Key ya estaba revocada.");
  await prisma.apiKeyFinanzas.update({ where: { id }, data: { revocadaAt: new Date(), revocadaPorId: actor.id } });
  await auditar(actor, "apikey.revocar", "ApiKeyFinanzas", id, { nombre: k.nombre, prefijo: k.prefijo });
}

export async function validarApiKey(secreto: string) {
  if (!secreto.startsWith(PREFIJO_KEY)) return null;
  const k = await prisma.apiKeyFinanzas.findUnique({ where: { hash: sha256(secreto) } });
  if (!k || k.revocadaAt) return null;
  if (!k.ultimoUso || Date.now() - k.ultimoUso.getTime() > 60_000) await prisma.apiKeyFinanzas.update({ where: { id: k.id }, data: { ultimoUso: new Date() } }).catch(() => {});
  return k;
}

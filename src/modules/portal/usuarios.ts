/**
 * Accesos al portal de clientes (RF-POR-01/02/05): alta con enlace de activación de
 * un solo uso, desactivar/reactivar, restablecer contraseña y eliminar.
 */
import type { PropositoToken } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sha256, tokenAleatorio } from "@/lib/cripto";
import { env } from "@/lib/env";
import { auditar, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { enviarEmail, escapeHtml, plantillaHtml } from "@/lib/email";

const HORAS_VALIDEZ = 72;

export async function emitirEnlace(userId: string, proposito: PropositoToken, actor: Actor) {
  const token = tokenAleatorio(32);
  await prisma.$transaction([
    prisma.oneTimeToken.updateMany({ where: { userId, usadoAt: null }, data: { usadoAt: new Date() } }),
    prisma.oneTimeToken.create({
      data: { userId, proposito, tokenHash: sha256(token), expiraAt: new Date(Date.now() + HORAS_VALIDEZ * 3600_000), creadoPorId: actor.id },
    }),
  ]);
  return `${env.appUrl}/portal/activar/${token}`;
}

export async function crearAccesoPortal(clienteId: string, datos: { nombre: string; email: string; esAdminCliente: boolean }, actor: Actor) {
  const existe = await prisma.user.findUnique({ where: { email: datos.email } });
  if (existe) throw new ErrorNegocio("Ya existe un usuario con ese email.", { email: "Email en uso" });
  const u = await prisma.user.create({ data: { ...datos, rol: "CLIENTE", clienteId, passwordCambiadaAt: null } });
  const enlace = await emitirEnlace(u.id, "ACTIVACION", actor);
  const cliente = await prisma.cliente.findUniqueOrThrow({ where: { id: clienteId } });
  const enviado = await enviarEmail(
    u.email,
    "Activá tu acceso al portal de Kodra",
    plantillaHtml(
      "Tu acceso al portal de clientes",
      `Hola ${escapeHtml(u.nombre)}, te dimos acceso al portal de clientes de Kodra para <b>${escapeHtml(cliente.nombre)}</b>.<br/><br/>
       Definí tu contraseña desde este enlace (válido por ${HORAS_VALIDEZ} horas y de un solo uso):<br/><br/>
       <a href="${enlace}" style="display:inline-block;background:#10B981;color:#08090A;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Activar mi acceso</a>`
    ),
    "portal.activacion"
  );
  await auditar(actor, "portal.usuario.crear", "User", u.id, { clienteId, email: u.email, esAdminCliente: u.esAdminCliente });
  return { usuario: u, enlace, enviado };
}

export async function restablecerAcceso(userId: string, actor: Actor) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.rol !== "CLIENTE") throw new ErrorNegocio("Sólo aplica a usuarios del portal.");
  await prisma.session.deleteMany({ where: { userId } });
  const enlace = await emitirEnlace(userId, "RESTABLECER", actor);
  const enviado = await enviarEmail(
    u.email,
    "Restablecé tu contraseña del portal de Kodra",
    plantillaHtml("Restablecer contraseña", `Hola ${escapeHtml(u.nombre)}, usá este enlace de un solo uso (válido ${HORAS_VALIDEZ} h) para definir una nueva contraseña:<br/><br/><a href="${enlace}" style="color:#1CE09A">${enlace}</a>`),
    "portal.restablecer"
  );
  await auditar(actor, "portal.usuario.restablecer", "User", userId);
  return { enlace, enviado };
}

export async function cambiarActivoPortal(userId: string, activo: boolean, actor: Actor) {
  const u = await prisma.user.update({ where: { id: userId }, data: { activo } });
  if (!activo) await prisma.session.deleteMany({ where: { userId } });
  await auditar(actor, activo ? "portal.usuario.reactivar" : "portal.usuario.desactivar", "User", userId, { email: u.email });
}

export async function eliminarAccesoPortal(userId: string, actor: Actor) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.rol !== "CLIENTE") throw new ErrorNegocio("Sólo se pueden eliminar accesos del portal desde aquí.");
  await prisma.user.delete({ where: { id: userId } });
  await auditar(actor, "portal.usuario.eliminar", "User", userId, { email: u.email, clienteId: u.clienteId });
}

/** Canje del enlace de un solo uso → define la contraseña. */
export async function canjearEnlace(token: string, password: string) {
  const t = await prisma.oneTimeToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!t || t.usadoAt || t.expiraAt < new Date() || !t.user.activo) throw new ErrorNegocio("El enlace no es válido o ya fue utilizado. Pedile uno nuevo a Kodra.");
  return t;
}

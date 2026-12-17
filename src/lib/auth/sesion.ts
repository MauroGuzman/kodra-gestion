/**
 * Sesiones opacas en base de datos (cookie HttpOnly con token aleatorio; en la BD
 * sólo se guarda su hash). Superficies separadas: PANEL y PORTAL usan cookies
 * distintas, así una sesión de cliente nunca abre el panel y viceversa.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Superficie, User } from "@prisma/client";
import { prisma } from "../db";
import { env } from "../env";
import { sha256, tokenAleatorio } from "../cripto";
import { ipCliente, userAgent } from "../request";
import type { Actor } from "../auditoria";

export const COOKIE: Record<Superficie, string> = { PANEL: "kodra_sesion", PORTAL: "kodra_portal" };

export type Usuario = Pick<User, "id" | "email" | "nombre" | "rol" | "clienteId" | "esAdminCliente" | "totpHabilitado" | "color" | "passwordCambiadaAt"> & {
  socioNumero: number | null;
};

export type SesionActiva = { sesionId: string; usuario: Usuario; pendiente2fa: boolean; superficie: Superficie };

export async function crearSesion(userId: string, superficie: Superficie, pendiente2fa: boolean) {
  const token = tokenAleatorio(32);
  const dias = superficie === "PANEL" ? env.sessionDays : Math.min(env.sessionDays, 7);
  const expiraAt = new Date(Date.now() + dias * 86_400_000);
  await prisma.session.create({
    data: { tokenHash: sha256(token), userId, superficie, pendiente2fa, ip: await ipCliente(), userAgent: await userAgent(), expiraAt },
  });
  const jar = await cookies();
  jar.set(COOKIE[superficie], token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.secureCookies,
    path: "/",
    expires: expiraAt,
  });
}

export async function leerSesion(superficie: Superficie): Promise<SesionActiva | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE[superficie])?.value;
  if (!token) return null;
  const s = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { socio: { select: { numero: true } } } } },
  });
  if (!s || s.superficie !== superficie || s.expiraAt < new Date() || !s.user.activo) return null;
  if (superficie === "PANEL" && s.user.rol === "CLIENTE") return null;
  if (superficie === "PORTAL" && s.user.rol !== "CLIENTE") return null;
  // refresco perezoso del último uso (cada 5 min)
  if (Date.now() - s.ultimoUso.getTime() > 5 * 60_000) {
    await prisma.session.update({ where: { id: s.id }, data: { ultimoUso: new Date() } }).catch(() => {});
  }
  const u = s.user;
  return {
    sesionId: s.id,
    pendiente2fa: s.pendiente2fa,
    superficie,
    usuario: {
      id: u.id,
      email: u.email,
      nombre: u.nombre,
      rol: u.rol,
      clienteId: u.clienteId,
      esAdminCliente: u.esAdminCliente,
      totpHabilitado: u.totpHabilitado,
      color: u.color,
      passwordCambiadaAt: u.passwordCambiadaAt,
      socioNumero: u.socio?.numero ?? null,
    },
  };
}

export async function cerrarSesion(superficie: Superficie) {
  const jar = await cookies();
  const token = jar.get(COOKIE[superficie])?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(COOKIE[superficie]);
}

export async function completar2fa(sesionId: string) {
  await prisma.session.update({ where: { id: sesionId }, data: { pendiente2fa: false } });
}

export async function invalidarSesionesDe(userId: string, exceptoSesionId?: string) {
  await prisma.session.deleteMany({ where: { userId, ...(exceptoSesionId ? { id: { not: exceptoSesionId } } : {}) } });
}

// --------------------------------------------------------------------------
//  Guardas para páginas (redirigen) — RBAC verificado en el servidor (RF-SEG-03)
// --------------------------------------------------------------------------

export async function requierePanel(): Promise<SesionActiva> {
  const s = await leerSesion("PANEL");
  if (!s) redirect("/login");
  if (s.pendiente2fa) redirect("/login/2fa");
  if (!s.usuario.passwordCambiadaAt) redirect("/cuenta/primer-ingreso");
  return s;
}

export async function requiereSocio(): Promise<SesionActiva> {
  const s = await requierePanel();
  if (s.usuario.rol !== "SOCIO") redirect("/sin-permiso");
  return s;
}

export async function requierePortal(): Promise<SesionActiva> {
  const s = await leerSesion("PORTAL");
  if (!s) redirect("/portal/login");
  if (s.pendiente2fa) redirect("/portal/login/2fa");
  return s;
}

export async function actorDe(s: SesionActiva): Promise<Actor> {
  return { tipo: "USUARIO", id: s.usuario.id, nombre: s.usuario.nombre, ip: await ipCliente() };
}

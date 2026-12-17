"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { ejecutar, ErrorNegocio, obj, type EstadoAccion } from "@/lib/acciones";
import { cerrarSesion, completar2fa, crearSesion, invalidarSesionesDe, leerSesion } from "@/lib/auth/sesion";
import { autenticar, hashPassword, validarPolitica, verificarSegundoFactor } from "@/modules/auth/servicio";
import { ipCliente } from "@/lib/request";
import { auditar } from "@/lib/auditoria";

const zLogin = z.object({ email: z.string().min(3, "Ingresá tu email"), password: z.string().min(1, "Ingresá tu contraseña") });

export async function loginPanel(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  let destino = "/";
  const r = await ejecutar(async () => {
    const d = zLogin.parse(obj(fd));
    const ip = await ipCliente();
    const user = await autenticar(d.email, d.password, "PANEL", ip);
    await crearSesion(user.id, "PANEL", user.totpHabilitado);
    await auditar({ tipo: "USUARIO", id: user.id, nombre: user.nombre, ip }, "login", "User", user.id, { superficie: "PANEL", requiere2fa: user.totpHabilitado });
    destino = user.totpHabilitado ? "/login/2fa" : !user.passwordCambiadaAt ? "/cuenta/primer-ingreso" : "/";
  });
  if (r.ok) redirect(destino);
  return r;
}

export async function segundoFactor(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const superficie = fd.get("superficie") === "PORTAL" ? "PORTAL" : "PANEL";
  let destino = superficie === "PANEL" ? "/" : "/portal";
  const r = await ejecutar(async () => {
    const s = await leerSesion(superficie);
    if (!s || !s.pendiente2fa) throw new ErrorNegocio("La sesión expiró. Ingresá nuevamente.");
    await verificarSegundoFactor(s.usuario.id, String(fd.get("codigo") ?? ""), await ipCliente());
    await completar2fa(s.sesionId);
    if (superficie === "PANEL" && !s.usuario.passwordCambiadaAt) destino = "/cuenta/primer-ingreso";
  });
  if (r.ok) redirect(destino);
  return r;
}

export async function logout() {
  await cerrarSesion("PANEL");
  redirect("/login");
}

/** Cambio obligatorio de la contraseña temporal en el primer ingreso. */
export async function primerIngreso(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const r = await ejecutar(async () => {
    const s = await leerSesion("PANEL");
    if (!s || s.pendiente2fa) throw new ErrorNegocio("La sesión expiró. Ingresá nuevamente.");
    const nueva = String(fd.get("nueva") ?? "");
    const rep = String(fd.get("repetir") ?? "");
    const pol = validarPolitica(nueva);
    if (pol) throw new ErrorNegocio(pol, { nueva: pol });
    if (nueva !== rep) throw new ErrorNegocio("Las contraseñas no coinciden.", { repetir: "No coincide" });
    const u = await prisma.user.findUniqueOrThrow({ where: { id: s.usuario.id } });
    if (u.passwordHash && (await bcrypt.compare(nueva, u.passwordHash))) throw new ErrorNegocio("Elegí una contraseña distinta a la temporal.", { nueva: "Debe ser distinta" });
    await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(nueva), passwordCambiadaAt: new Date() } });
    await invalidarSesionesDe(u.id, s.sesionId);
    await auditar({ tipo: "USUARIO", id: u.id, nombre: u.nombre, ip: await ipCliente() }, "password.cambio_inicial", "User", u.id);
  });
  if (r.ok) redirect("/");
  return r;
}

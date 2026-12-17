"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ctxCliente, ejecutar, ErrorNegocio, obj, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { cerrarSesion, crearSesion, invalidarSesionesDe } from "@/lib/auth/sesion";
import { autenticar, hashPassword, validarPolitica } from "@/modules/auth/servicio";
import QRCode from "qrcode";
import { cambiarPassword, confirmar2fa, desactivar2fa, iniciar2fa } from "@/modules/cuenta/servicio";
import { canjearEnlace } from "@/modules/portal/usuarios";
import { crearPedido, responder } from "@/modules/cambios/servicio";
import { ipCliente } from "@/lib/request";
import { auditar } from "@/lib/auditoria";
import { consumirRateLimit } from "@/lib/rateLimit";

const zLogin = z.object({ email: z.string().min(3, "Ingresá tu email"), password: z.string().min(1, "Ingresá tu contraseña") });

export async function loginPortal(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  let destino = "/portal";
  const r = await ejecutar(async () => {
    const d = zLogin.parse(obj(fd));
    const ip = await ipCliente();
    const user = await autenticar(d.email, d.password, "PORTAL", ip);
    if (!user.clienteId) throw new ErrorNegocio("Email o contraseña incorrectos.");
    await crearSesion(user.id, "PORTAL", user.totpHabilitado);
    await auditar({ tipo: "USUARIO", id: user.id, nombre: user.nombre, ip }, "login", "User", user.id, { superficie: "PORTAL" });
    if (user.totpHabilitado) destino = "/portal/login/2fa";
  });
  if (r.ok) redirect(destino);
  return r;
}

export async function logoutPortal() {
  await cerrarSesion("PORTAL");
  redirect("/portal/login");
}

/** RF-POR-01: el contacto define su contraseña con el enlace de un solo uso. */
export async function activarAcceso(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  const r = await ejecutar(async () => {
    const ip = await ipCliente();
    const rl = await consumirRateLimit(`activar:${ip}`, 10, 900);
    if (!rl.ok) throw new ErrorNegocio("Demasiados intentos. Probá más tarde.");
    const token = String(fd.get("token") ?? "");
    const nueva = String(fd.get("nueva") ?? "");
    const rep = String(fd.get("repetir") ?? "");
    const pol = validarPolitica(nueva);
    if (pol) throw new ErrorNegocio(pol, { nueva: pol });
    if (nueva !== rep) throw new ErrorNegocio("Las contraseñas no coinciden.", { repetir: "No coincide" });
    const t = await canjearEnlace(token, nueva);
    if (t.user.rol !== "CLIENTE") throw new ErrorNegocio("El enlace no es válido.");
    const hash = await hashPassword(nueva);
    const ok = await prisma.$transaction(async (tx) => {
      // Marcado atómico: si dos pestañas canjean a la vez, sólo una gana.
      const n = await tx.oneTimeToken.updateMany({ where: { id: t.id, usadoAt: null }, data: { usadoAt: new Date() } });
      if (n.count !== 1) return false;
      await tx.user.update({ where: { id: t.userId }, data: { passwordHash: hash, passwordCambiadaAt: new Date(), intentosFallidos: 0, bloqueadoHasta: null } });
      return true;
    });
    if (!ok) throw new ErrorNegocio("El enlace ya fue utilizado.");
    await invalidarSesionesDe(t.userId);
    await auditar({ tipo: "USUARIO", id: t.userId, nombre: t.user.nombre, ip }, t.proposito === "ACTIVACION" ? "portal.activar" : "portal.restablecer_password", "User", t.userId);
    await crearSesion(t.userId, "PORTAL", t.user.totpHabilitado);
  });
  if (r.ok) redirect("/portal");
  return r;
}

async function proyectoDelCliente(clienteId: string, proyectoId: string) {
  const p = await prisma.proyecto.findFirst({ where: { id: proyectoId, clienteId }, select: { id: true, estado: true } });
  if (!p) throw new ErrorNegocio("Proyecto no encontrado.");
  return p;
}

/** RF-POR-04: pedido de nueva funcionalidad (notifica a los socios). */
export async function solicitarFuncionalidad(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxCliente();
    const rl = await consumirRateLimit(`portal:pedido:${c.s.usuario.id}`, 10, 3600);
    if (!rl.ok) throw new ErrorNegocio("Enviaste muchas solicitudes seguidas. Probá en un rato.");
    const d = z.object({ proyectoId: z.string().min(1, "Elegí el proyecto"), titulo: zTexto(150), descripcion: zTexto(4000) }).parse(obj(fd));
    const p = await proyectoDelCliente(c.s.usuario.clienteId!, d.proyectoId);
    if (p.estado === "CERRADO") throw new ErrorNegocio("El proyecto está cerrado. Escribinos para reactivarlo.");
    await crearPedido(d, "PORTAL", c.actor);
    revalidatePath("/portal/solicitudes");
    return { mensaje: "¡Recibimos tu solicitud! Te enviaremos el presupuesto por este medio." };
  });
}

/** RF-POR-04: aprobar o rechazar un presupuesto (sólo perfiles administradores del cliente). */
export async function responderPresupuesto(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxCliente();
    if (!c.s.usuario.esAdminCliente) throw new ErrorNegocio("Sólo los administradores de tu empresa pueden aprobar o rechazar presupuestos.");
    const aprobar = fd.get("aprobar") === "1";
    const nota = zTextoOpc(1000).parse(fd.get("motivo"));
    await responder(String(fd.get("id")), aprobar, nota, c.actor, c.s.usuario.clienteId!);
    revalidatePath("/portal/solicitudes");
    revalidatePath("/portal");
    return { mensaje: aprobar ? "Presupuesto aprobado. Generamos el cobro correspondiente." : "Presupuesto rechazado." };
  });
}

/** RF-POR-05: cambio de contraseña (o alta de contraseña si el usuario entró sólo por SSO). */
export async function cambiarPasswordPortal(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxCliente();
    const u = await prisma.user.findUniqueOrThrow({ where: { id: c.s.usuario.id } });
    const nueva = String(fd.get("nueva") ?? "");
    const rep = String(fd.get("repetir") ?? "");
    if (!u.passwordHash) {
      const pol = validarPolitica(nueva);
      if (pol) throw new ErrorNegocio(pol, { nueva: pol });
      if (nueva !== rep) throw new ErrorNegocio("Las contraseñas no coinciden.", { repetir: "No coincide" });
      await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(nueva), passwordCambiadaAt: new Date() } });
      await auditar(c.actor, "password.definir", "User", u.id);
      return { mensaje: "Contraseña definida. Ya podés ingresar también con email y contraseña." };
    }
    await cambiarPassword(u.id, c.s.sesionId, String(fd.get("actual") ?? ""), nueva, rep, c.actor);
    return { mensaje: "Contraseña actualizada. Se cerraron tus otras sesiones." };
  });
}

// ---- 2FA opcional para usuarios del portal (RF-SEG-02) ----------------------

export async function portalIniciar2fa(_: EstadoAccion): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxCliente();
    const r = await iniciar2fa(c.s.usuario.id);
    const qr = await QRCode.toDataURL(r.url, { margin: 1, width: 220, color: { dark: "#08090A", light: "#F8FAFC" } });
    return { datos: { qr, secreto: r.secreto } };
  });
}

export async function portalConfirmar2fa(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxCliente();
    await confirmar2fa(c.s.usuario.id, String(fd.get("codigo") ?? ""), c.actor);
    return { mensaje: "Verificación en dos pasos activada." };
  });
}

export async function portalDesactivar2fa(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxCliente();
    await desactivar2fa(c.s.usuario.id, String(fd.get("codigo") ?? ""), c.actor);
    return { mensaje: "Verificación en dos pasos desactivada." };
  });
}

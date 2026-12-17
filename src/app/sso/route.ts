import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { crearSesion } from "@/lib/auth/sesion";
import { ipCliente } from "@/lib/request";
import { consumirRateLimit } from "@/lib/rateLimit";
import { auditar, bitacora, type Actor } from "@/lib/auditoria";
import { AUD_SSO, ErrorToken, consumirJti, verificarToken } from "@/modules/integracion/tokens";

/**
 * RF-SSO-01/02: ingreso al portal con un pase firmado por el sistema del cliente.
 * GET /sso?token=… o POST (form) con campo "token".
 */
async function procesar(token: string) {
  const ip = await ipCliente();
  const fallo = (motivo: string) => NextResponse.redirect(`${env.appUrl}/portal/login?error=sso`, { status: 303, headers: { "X-SSO-Error": encodeURIComponent(motivo).slice(0, 200) } });
  const rl = await consumirRateLimit(`sso:ip:${ip}`, 30, 60);
  if (!rl.ok) return fallo("rate_limit");
  try {
    const { proyecto, payload } = await verificarToken(token, AUD_SSO);
    await consumirJti(proyecto.id, String(payload.jti), payload.exp!);
    const email = String(payload.email).trim().toLowerCase();
    const nombre = String(payload.name ?? payload.nombre ?? email.split("@")[0]).slice(0, 120);
    let user = await prisma.user.findUnique({ where: { email } });
    if (user && (user.rol !== "CLIENTE" || user.clienteId !== proyecto.clienteId)) throw new ErrorToken("usuario", "El email pertenece a otro tipo de usuario o a otra empresa.", 403);
    if (user && !user.activo) throw new ErrorToken("usuario", "El acceso de este usuario está desactivado.", 403);
    let creado = false;
    if (!user) {
      if (!proyecto.ssoAutoCrearUsuario) throw new ErrorToken("usuario", "El usuario no tiene acceso al portal y el alta automática está deshabilitada.", 403);
      user = await prisma.user.create({ data: { email, nombre, rol: "CLIENTE", clienteId: proyecto.clienteId, esAdminCliente: true, creadoPorSso: true } });
      creado = true;
    } else if (!user.esAdminCliente) {
      user = await prisma.user.update({ where: { id: user.id }, data: { esAdminCliente: true } });
    }
    await prisma.user.update({ where: { id: user.id }, data: { ultimoAcceso: new Date() } });
    await crearSesion(user.id, "PORTAL", user.totpHabilitado);
    const actor: Actor = { tipo: "SSO", id: user.id, nombre: `${user.nombre} (SSO)`, ip };
    await bitacora(proyecto.id, "SSO", `Ingreso por SSO de ${email}${creado ? " (usuario creado automáticamente)" : ""}`, actor);
    await auditar(actor, "sso.ingreso", "User", user.id, { proyectoId: proyecto.id, creado, sub: String(payload.sub) }, { proyectoId: proyecto.id });
    return NextResponse.redirect(`${env.appUrl}${user.totpHabilitado ? "/portal/login/2fa" : `/portal/proyectos/${proyecto.id}`}`, 303);
  } catch (e) {
    const motivo = e instanceof ErrorToken ? `${e.codigo}: ${e.message}` : "error";
    await auditar({ tipo: "SISTEMA", id: null, nombre: "SSO", ip }, "sso.rechazado", "Proyecto", null, { motivo });
    if (!(e instanceof ErrorToken)) console.error("[sso]", e);
    return fallo(motivo);
  }
}

export async function GET(req: Request) {
  return procesar(new URL(req.url).searchParams.get("token") ?? "");
}

export async function POST(req: Request) {
  const fd = await req.formData().catch(() => null);
  return procesar(String(fd?.get("token") ?? ""));
}

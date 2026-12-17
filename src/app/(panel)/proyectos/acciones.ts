"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  ctxPanel,
  ctxSocio,
  ejecutar,
  exigirProyecto,
  lista,
  obj,
  zBool,
  zFechaOpc,
  zImporteOpc,
  zMoneda,
  zTexto,
  zTextoOpc,
  zUrlOpc,
  ErrorNegocio,
  type EstadoAccion,
} from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { bitacora, auditar } from "@/lib/auditoria";
import { actualizarProyecto, cambiarEstadoProyecto, crearProyecto, eliminarProyecto, reordenarKanban, rotarSecreto } from "@/modules/proyectos/servicio";
import { assetDesdeArchivo, extraerFavicon } from "@/modules/assets/servicio";
import { decodeJwt } from "jose";
import { descifrar } from "@/lib/cripto";
import { env } from "@/lib/env";
import { zEmail } from "@/lib/acciones";
import { AUD_API, AUD_SSO, ErrorToken, firmarPrueba, verificarToken } from "@/modules/integracion/tokens";

const ESTADOS = ["PROPUESTA", "EN_DESARROLLO", "ENTREGADO", "EN_MANTENIMIENTO", "CERRADO"] as const;
const TIPOS = ["SITIO_WEB", "TIENDA", "APP_MOVIL", "SISTEMA_A_MEDIDA", "LANDING", "API_INTEGRACION", "OTRO"] as const;

const zProyecto = z
  .object({
    clienteId: z.string().min(1, "Elegí un cliente"),
    nombre: zTexto(150),
    tipo: z.enum(TIPOS),
    stack: z.preprocess((v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20) : []), z.array(z.string().max(40))),
    fechaInicio: zFechaOpc,
    fechaEntrega: zFechaOpc,
    montoDesarrollo: zImporteOpc,
    moneda: zMoneda,
    socioReferenteId: zTextoOpc(40),
    color: z.preprocess((v) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : "#10B981"), z.string()),
    notasInternas: zTextoOpc(5000),
    publicable: zBool,
    destacado: zBool,
    descripcionPublica: zTextoOpc(1500),
    urlPublica: zUrlOpc,
  })
  .refine((d) => !d.fechaInicio || !d.fechaEntrega || d.fechaEntrega >= d.fechaInicio, { message: "La entrega no puede ser anterior al inicio", path: ["fechaEntrega"] });

export async function guardarProyecto(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = zProyecto.parse(obj(fd));
    const colaboradores = lista(fd, "colaboradores");
    const logo = await assetDesdeArchivo(fd.get("logo"), c.actor.id);
    const id = String(fd.get("id") ?? "");
    if (id) {
      await actualizarProyecto(id, d, colaboradores, logo ? { id: logo.id } : fd.get("quitarLogo") === "on" ? { id: null } : undefined, c.actor);
      revalidatePath(`/proyectos/${id}`);
      return { mensaje: "Proyecto actualizado." };
    }
    const estado = z.enum(ESTADOS).parse(fd.get("estado") ?? "PROPUESTA");
    const p = await crearProyecto(d, estado, colaboradores, logo?.id ?? null, c.actor);
    return { mensaje: "Proyecto creado.", datos: { id: p.id } };
  });
}

export async function moverProyecto(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const estado = z.enum(ESTADOS).parse(fd.get("estado"));
    await cambiarEstadoProyecto(String(fd.get("id")), estado, c.actor);
    revalidatePath("/proyectos");
  });
}

/** Llamado desde el kanban (drag & drop). */
export async function reordenar(estado: string, ids: string[], movidoId: string): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await reordenarKanban(z.enum(ESTADOS).parse(estado), z.array(z.string()).max(500).parse(ids), movidoId, c.actor);
    revalidatePath("/proyectos");
  });
}

export async function borrarProyecto(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await eliminarProyecto(String(fd.get("id")), c.actor);
  });
}

export async function logoDesdeSitio(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const p = await prisma.proyecto.findUniqueOrThrow({ where: { id }, include: { enlaces: { where: { tipo: "PRODUCCION" }, take: 1 } } });
    const url = String(fd.get("url") || "") || p.urlPublica || p.enlaces[0]?.url;
    if (!url) throw new ErrorNegocio("Cargá un enlace de producción o la URL pública del proyecto para extraer el ícono.");
    const a = await extraerFavicon(url, c.actor.id);
    await prisma.proyecto.update({ where: { id }, data: { logoId: a.id, logoOrigen: "FAVICON" } });
    await bitacora(id, "SISTEMA", `Logo extraído automáticamente de ${new URL(url).hostname}`, c.actor);
    revalidatePath(`/proyectos/${id}`);
    return { mensaje: "Logo actualizado desde el sitio." };
  });
}

// ---- Credenciales: SOLO referencias (RF-PRO-08 / RF-SEG-04) -------------------
const PATRON_SECRETO = /(password|contrase(ñ|n)a|clave|pass)\s*[:=]\s*\S+/i;

const zCredencial = z.object({
  servicio: zTexto(120),
  usuario: zTextoOpc(120),
  referencia: zTexto(300).refine((s) => !PATRON_SECRETO.test(s), "Escribí sólo dónde está guardada la clave (ej. Bitwarden › Kodra › Cliente › cPanel), nunca la clave."),
  url: zUrlOpc,
  notas: zTextoOpc(1000).refine((s) => !s || !PATRON_SECRETO.test(s), "Las notas no pueden contener contraseñas."),
});

export async function guardarCredencial(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const proyectoId = String(fd.get("proyectoId"));
    await exigirProyecto(c, proyectoId);
    const d = zCredencial.parse(obj(fd));
    const id = String(fd.get("id") ?? "");
    if (id) await prisma.credencial.update({ where: { id, proyectoId }, data: d });
    else await prisma.credencial.create({ data: { ...d, proyectoId } });
    await auditar(c.actor, id ? "credencial.editar" : "credencial.crear", "Credencial", id || null, { servicio: d.servicio }, { proyectoId });
    revalidatePath(`/proyectos/${proyectoId}`);
  });
}

export async function borrarCredencial(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const cr = await prisma.credencial.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
    await exigirProyecto(c, cr.proyectoId);
    await prisma.credencial.delete({ where: { id: cr.id } });
    await auditar(c.actor, "credencial.eliminar", "Credencial", cr.id, { servicio: cr.servicio }, { proyectoId: cr.proyectoId });
  });
}

// ---- Bitácora: notas manuales (RF-PRO-07) -------------------------------------
export async function agregarNota(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const proyectoId = String(fd.get("proyectoId"));
    await exigirProyecto(c, proyectoId);
    const texto = zTexto(3000).parse(fd.get("nota"));
    await bitacora(proyectoId, "NOTA", texto, c.actor);
    revalidatePath(`/proyectos/${proyectoId}`);
  });
}

// ---- SSO / API de clientes (RF-SSO-03, RF-API-03) ------------------------------
export async function configurarAccesoExterno(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const d = z.object({ ssoHabilitado: zBool, ssoAutoCrearUsuario: zBool, apiClientesHabilitada: zBool }).parse(obj(fd));
    await prisma.proyecto.update({ where: { id }, data: d });
    await bitacora(id, "SSO", `SSO ${d.ssoHabilitado ? "habilitado" : "deshabilitado"} · alta automática ${d.ssoAutoCrearUsuario ? "sí" : "no"} · API de clientes ${d.apiClientesHabilitada ? "habilitada" : "deshabilitada"}`, c.actor);
    await auditar(c.actor, "proyecto.acceso_externo", "Proyecto", id, d, { proyectoId: id });
    return { mensaje: "Configuración guardada." };
  });
}

export async function rotarClave(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const secreto = await rotarSecreto(id, c.actor);
    return { mensaje: "Clave rotada. Actualizala en los sistemas del cliente.", datos: { secreto, mantenerAbierto: true } };
  });
}

export async function revelarClave(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const p = await prisma.proyecto.findUniqueOrThrow({ where: { id }, select: { secretoEnc: true } });
    if (!p.secretoEnc) throw new ErrorNegocio("El proyecto no tiene clave. Rotala para generar una.");
    await auditar(c.actor, "proyecto.secreto.revelar", "Proyecto", id, undefined, { proyectoId: id });
    return { datos: { secreto: descifrar(p.secretoEnc), mantenerAbierto: true } };
  });
}

/** Genera un pase SSO de prueba (60 s, un solo uso) firmado con la clave del proyecto. */
export async function generarPasePrueba(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const d = z.object({ email: zEmail, nombre: zTexto(120) }).parse(obj(fd));
    const p = await prisma.proyecto.findUniqueOrThrow({ where: { id }, select: { secretoEnc: true, ssoHabilitado: true } });
    if (!p.ssoHabilitado) throw new ErrorNegocio("Habilitá el SSO del proyecto antes de generar un pase.");
    const token = await firmarPrueba(id, p.secretoEnc!, AUD_SSO, { sub: `prueba-${d.email}`, email: d.email, name: d.nombre, role: "admin" });
    await auditar(c.actor, "sso.pase_prueba", "Proyecto", id, { email: d.email }, { proyectoId: id });
    return { mensaje: "Pase generado: vence en 60 segundos y sirve una sola vez.", datos: { enlace: `${env.appUrl}/sso?token=${encodeURIComponent(token)}`, mantenerAbierto: true } };
  });
}

/** Genera un token de API de prueba (10 min). */
export async function generarTokenApiPrueba(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const p = await prisma.proyecto.findUniqueOrThrow({ where: { id }, select: { secretoEnc: true } });
    const token = await firmarPrueba(id, p.secretoEnc!, AUD_API, { sub: "prueba-panel", role: "admin" });
    await auditar(c.actor, "api_clientes.token_prueba", "Proyecto", id, undefined, { proyectoId: id });
    return { datos: { token, mantenerAbierto: true } };
  });
}

/** Probador de tokens (RF-API-04 / RF-SSO): valida sin consumir y explica cada verificación. */
export async function probarToken(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    await ctxSocio();
    const id = String(fd.get("id"));
    const token = String(fd.get("token") ?? "").trim().replace(/^Bearer\s+/i, "");
    const aud = fd.get("audiencia") === AUD_SSO ? AUD_SSO : AUD_API;
    const lineas: string[] = [];
    try {
      const dec = decodeJwt(token);
      lineas.push(`· iss=${dec.iss ?? "—"} aud=${JSON.stringify(dec.aud ?? "—")} iat=${dec.iat ?? "—"} exp=${dec.exp ?? "—"}${dec.jti ? ` jti=${dec.jti}` : ""}`);
      if (dec.iss && dec.iss !== id) lineas.push(`✗ El "iss" (${dec.iss}) no corresponde a este proyecto (${id}).`);
    } catch {
      /* el verificador informa el formato */
    }
    try {
      const r = await verificarToken(token, aud);
      if (r.proyecto.id !== id) throw new ErrorToken("iss", "El token pertenece a otro proyecto.");
      lineas.push("✓ Formato JWT y algoritmo HS256");
      lineas.push("✓ Firma válida con la clave vigente del proyecto");
      lineas.push(`✓ Audiencia "${aud}"`);
      lineas.push(`✓ Vigente (vence ${new Date((r.payload.exp ?? 0) * 1000).toLocaleTimeString("es-AR", { timeZone: env.timezone })}, vida ${(r.payload.exp ?? 0) - (r.payload.iat ?? 0)} s)`);
      if (aud === AUD_SSO) {
        const usado = await prisma.ssoTokenUso.findUnique({ where: { jti: `${id}:${r.payload.jti}`.slice(0, 190) } });
        lineas.push(usado ? "✗ El jti ya fue utilizado: el portal lo rechazará." : "✓ jti sin usar · email y rol administrador presentes");
      }
      return { mensaje: "Token válido.", datos: { diagnostico: lineas, mantenerAbierto: true } };
    } catch (e) {
      if (e instanceof ErrorToken) {
        lineas.push(`✗ ${e.message}`);
        return { error: "El token no es válido.", datos: { diagnostico: lineas, mantenerAbierto: true } };
      }
      throw e;
    }
  });
}

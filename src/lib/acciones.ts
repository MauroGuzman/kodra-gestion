/**
 * Infraestructura de Server Actions: validación con zod, errores de negocio con
 * mensajes claros (RF-GEN-04) y guardas de rol verificadas en el servidor (RF-SEG-03).
 */
import { unstable_rethrow } from "next/navigation";
import { Prisma } from "@prisma/client";
import { z, ZodError } from "zod";
import "./zodEs";
import { leerSesion, type SesionActiva } from "./auth/sesion";
import { ipCliente } from "./request";
import type { Actor } from "./auditoria";
import { parseImporte } from "./dinero";
import { esISODate, esPeriodo } from "./fechas";
import { prisma } from "./db";

export type EstadoAccion = {
  ok?: boolean;
  error?: string;
  mensaje?: string;
  campos?: Record<string, string>;
  datos?: Record<string, unknown>;
  ts?: number;
};

export class ErrorNegocio extends Error {
  campos?: Record<string, string>;
  constructor(mensaje: string, campos?: Record<string, string>) {
    super(mensaje);
    this.campos = campos;
  }
}

export function errorDe(e: unknown): EstadoAccion {
  unstable_rethrow(e);
  if (e instanceof ErrorNegocio) return { ok: false, error: e.message, campos: e.campos, ts: Date.now() };
  if (e instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const i of e.issues) campos[i.path.join(".") || "_"] = i.message;
    return { ok: false, error: "Revisá los campos marcados.", campos, ts: Date.now() };
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return { ok: false, error: "Ya existe un registro con esos datos (valor duplicado).", ts: Date.now() };
    if (e.code === "P2003" || e.code === "P2014")
      return { ok: false, error: "No se puede completar: el registro tiene datos asociados que dependen de él.", ts: Date.now() };
    if (e.code === "P2025") return { ok: false, error: "El registro ya no existe.", ts: Date.now() };
  }
  console.error("[accion] error inesperado", e);
  return { ok: false, error: "Ocurrió un error inesperado. Intentá nuevamente.", ts: Date.now() };
}

/** Ejecuta una acción y normaliza el resultado. */
export async function ejecutar(fn: () => Promise<EstadoAccion | void>): Promise<EstadoAccion> {
  try {
    const r = await fn();
    return { ok: !r?.error, ts: Date.now(), ...(r ?? {}) };
  } catch (e) {
    return errorDe(e);
  }
}

export type Contexto = { s: SesionActiva; actor: Actor };

async function ctx(s: SesionActiva | null, cond: (s: SesionActiva) => boolean, msg: string): Promise<Contexto> {
  if (!s || s.pendiente2fa) throw new ErrorNegocio("Tu sesión venció. Volvé a ingresar.");
  if (!cond(s)) throw new ErrorNegocio(msg);
  return { s, actor: { tipo: "USUARIO", id: s.usuario.id, nombre: s.usuario.nombre, ip: await ipCliente() } };
}

export async function ctxSocio(): Promise<Contexto> {
  return ctx(await leerSesion("PANEL"), (s) => s.usuario.rol === "SOCIO", "Sólo los socios administradores pueden realizar esta acción.");
}

export async function ctxPanel(): Promise<Contexto> {
  return ctx(await leerSesion("PANEL"), (s) => s.usuario.rol === "SOCIO" || s.usuario.rol === "COLABORADOR", "Permiso insuficiente.");
}

export async function ctxCliente(): Promise<Contexto> {
  const s = await leerSesion("PORTAL");
  return ctx(s, (x) => x.usuario.rol === "CLIENTE" && !!x.usuario.clienteId, "Permiso insuficiente.");
}

/** Colaboradores: sólo proyectos asignados. Socios: todos. */
export async function puedeVerProyecto(s: SesionActiva, proyectoId: string): Promise<boolean> {
  if (s.usuario.rol === "SOCIO") return true;
  if (s.usuario.rol !== "COLABORADOR") return false;
  const a = await prisma.proyectoColaborador.findUnique({ where: { proyectoId_userId: { proyectoId, userId: s.usuario.id } } });
  return !!a;
}

export async function exigirProyecto(c: Contexto, proyectoId: string) {
  if (!(await puedeVerProyecto(c.s, proyectoId))) throw new ErrorNegocio("No tenés acceso a este proyecto.");
}

/** Filtro Prisma de proyectos visibles para el usuario. */
export function filtroProyectosVisibles(s: SesionActiva): Prisma.ProyectoWhereInput {
  if (s.usuario.rol === "SOCIO") return {};
  return { colaboradores: { some: { userId: s.usuario.id } } };
}

// --------------------------------------------------------------------------
//  Helpers de FormData + zod
// --------------------------------------------------------------------------

export function obj(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) o[k] = v;
  return o;
}

export function lista(fd: FormData, k: string): string[] {
  return fd.getAll(k).filter((v): v is string => typeof v === "string" && v.length > 0);
}

const vacioANull = (v: unknown) => (v === null || (typeof v === "string" && v.trim() === "") ? undefined : typeof v === "string" ? v.trim() : v);

export const zTexto = (max = 200) => z.preprocess(vacioANull, z.string({ required_error: "Campo obligatorio" }).min(1, "Campo obligatorio").max(max, `Máximo ${max} caracteres`));
export const zTextoOpc = (max = 2000) => z.preprocess(vacioANull, z.string().max(max, `Máximo ${max} caracteres`).optional());
export const zEmail = z.preprocess(vacioANull, z.string({ required_error: "Campo obligatorio" }).email("Email inválido").max(200).transform((s) => s.toLowerCase()));
export const zEmailOpc = z.preprocess(vacioANull, z.string().email("Email inválido").max(200).optional());
export const zUrlOpc = z.preprocess(vacioANull, z.string().url("URL inválida (incluí https://)").max(500).optional());
export const zUrl = z.preprocess(vacioANull, z.string({ required_error: "Campo obligatorio" }).url("URL inválida (incluí https://)").max(500));
export const zFecha = z.preprocess(vacioANull, z.string({ required_error: "Fecha obligatoria" }).refine(esISODate, "Fecha inválida"));
export const zFechaOpc = z.preprocess(vacioANull, z.string().refine(esISODate, "Fecha inválida").optional());
export const zPeriodo = z.preprocess(vacioANull, z.string({ required_error: "Mes obligatorio" }).refine(esPeriodo, "Mes inválido"));
export const zBool = z.preprocess((v) => v === "on" || v === "true" || v === "1" || v === true, z.boolean());
export const zEntero = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === undefined ? undefined : Number(v)), z.number({ required_error: "Campo obligatorio", invalid_type_error: "Número inválido" }).int("Debe ser entero").min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`));
export const zMoneda = z.enum(["ARS", "USD"], { errorMap: () => ({ message: "Moneda inválida" }) });

/** Importe en formato local, estrictamente positivo (o >= 0 con permitirCero). */
export const zImporte = (opts?: { permitirCero?: boolean }) =>
  z.preprocess(
    (v) => {
      if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return undefined;
      const d = parseImporte(String(v));
      return d === null ? "INVALIDO" : d.toFixed(2);
    },
    z
      .string({ required_error: "Importe obligatorio" })
      .refine((s) => s !== "INVALIDO", "Importe inválido. Usá 150.000, 1.234,56 o 1234.56")
      .refine((s) => s === "INVALIDO" || Number(s) > 0 || (opts?.permitirCero && Number(s) === 0), opts?.permitirCero ? "No puede ser negativo" : "Debe ser mayor a cero")
  );
export const zImporteOpc = z.preprocess(
  (v) => {
    if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) return undefined;
    const d = parseImporte(String(v));
    return d === null ? "INVALIDO" : d.toFixed(2);
  },
  z.string().refine((s) => s !== "INVALIDO", "Importe inválido").refine((s) => s === "INVALIDO" || Number(s) >= 0, "No puede ser negativo").optional()
);

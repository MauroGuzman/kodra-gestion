/**
 * Utilidades comunes de las APIs JSON (RF-API-07/09/10): respuestas de error
 * uniformes, limitación de tasa por minuto y validación de rangos de fechas.
 */
import { NextResponse } from "next/server";
import { consumirRateLimit } from "@/lib/rateLimit";
import { diffDias, esISODate, esPeriodo, rangoMes } from "@/lib/fechas";

export class ErrorApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensaje: string,
    public detalles?: unknown,
    public headers?: Record<string, string>
  ) {
    super(mensaje);
  }
}

export function respuestaError(e: ErrorApi) {
  return NextResponse.json({ error: { codigo: e.codigo, mensaje: e.message, ...(e.detalles ? { detalles: e.detalles } : {}) } }, { status: e.status, headers: { "Cache-Control": "no-store", ...(e.headers ?? {}) } });
}

export function ok(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** Límite por minuto; devuelve los encabezados X-RateLimit-* o lanza 429. */
export async function limitar(clave: string, porMinuto: number) {
  const r = await consumirRateLimit(`api:${clave}`, porMinuto, 60);
  const headers = { "X-RateLimit-Limit": String(porMinuto), "X-RateLimit-Remaining": String(Math.max(0, r.restantes)), "X-RateLimit-Reset": String(r.reintentarEn) };
  if (!r.ok) throw new ErrorApi(429, "limite_excedido", `Superaste el límite de ${porMinuto} solicitudes por minuto. Reintentá en ${r.reintentarEn} s.`, undefined, { ...headers, "Retry-After": String(r.reintentarEn) });
  return headers;
}

export const MAX_DIAS_RANGO = 366;

/** ?mes=AAAA-MM  ó  ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (máx. 366 días). */
export function parsearRango(sp: URLSearchParams, opts: { requerido?: boolean } = {}): { periodo?: string; desde?: string; hasta?: string } {
  const mes = sp.get("mes");
  const desde = sp.get("desde");
  const hasta = sp.get("hasta");
  if (mes) {
    if (desde || hasta) throw new ErrorApi(400, "parametros_incompatibles", "Usá 'mes' o el rango 'desde'/'hasta', no ambos.");
    if (!esPeriodo(mes)) throw new ErrorApi(400, "mes_invalido", "El parámetro 'mes' debe tener formato AAAA-MM (ej. 2026-03).");
    const r = rangoMes(mes);
    return { periodo: mes, desde: r.desde, hasta: r.hasta };
  }
  if (desde || hasta) {
    if (!desde || !hasta) throw new ErrorApi(400, "rango_incompleto", "Indicá 'desde' y 'hasta' (AAAA-MM-DD).");
    if (!esISODate(desde)) throw new ErrorApi(400, "fecha_invalida", `'desde' no es una fecha válida (AAAA-MM-DD): ${desde}`);
    if (!esISODate(hasta)) throw new ErrorApi(400, "fecha_invalida", `'hasta' no es una fecha válida (AAAA-MM-DD): ${hasta}`);
    if (hasta < desde) throw new ErrorApi(400, "rango_invertido", "'hasta' no puede ser anterior a 'desde'.");
    if (diffDias(desde, hasta) + 1 > MAX_DIAS_RANGO) throw new ErrorApi(400, "rango_excedido", `El rango no puede superar ${MAX_DIAS_RANGO} días.`);
    return { desde, hasta };
  }
  if (opts.requerido) throw new ErrorApi(400, "rango_requerido", "Indicá 'mes' (AAAA-MM) o 'desde' y 'hasta' (AAAA-MM-DD).");
  return {};
}

/** Envuelve un handler: traduce ErrorApi y errores inesperados a JSON. */
export async function manejar(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErrorApi) return respuestaError(e);
    console.error("[api]", e);
    return respuestaError(new ErrorApi(500, "error_interno", "Error interno. Intentá nuevamente."));
  }
}

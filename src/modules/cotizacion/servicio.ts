/**
 * Cotización del dólar (RF-COB-05/06, RF-FIN-09).
 *  - Descarga diaria automática desde un servicio público (dolarapi.com).
 *  - Ajuste o carga manual por los socios (queda auditado).
 *  - Para valuar un día sin cotización se usa la última anterior disponible.
 */
import type { Cotizacion } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { getConfig } from "@/lib/config";
import { aDate, hoy, type ISODate } from "@/lib/fechas";
import { D, dec, type Dec } from "@/lib/dinero";
import { auditar, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";

export async function cotizacionVigente(fecha: ISODate = hoy(), tx: Tx = prisma): Promise<Cotizacion | null> {
  return tx.cotizacion.findFirst({ where: { fecha: { lte: aDate(fecha) } }, orderBy: { fecha: "desc" } });
}

/** Valor (ARS por USD) a usar según configuración (compra/venta). */
export async function valorCotizacion(fecha: ISODate = hoy(), tx: Tx = prisma): Promise<Dec | null> {
  const c = await cotizacionVigente(fecha, tx);
  if (!c) return null;
  const cfg = await getConfig("cotizacion", tx);
  return cfg.valor === "compra" ? dec(c.compra) : dec(c.venta);
}

export async function exigirCotizacion(fecha: ISODate, tx: Tx = prisma): Promise<Dec> {
  const v = await valorCotizacion(fecha, tx);
  if (!v) throw new ErrorNegocio("No hay cotización del dólar cargada para esa fecha. Actualizala o cargala manualmente desde el panel.");
  return v;
}

export async function descargarCotizacion(): Promise<{ compra: Dec; venta: Dec; casa: string }> {
  const cfg = await getConfig("cotizacion");
  const url = `${env.cotizacionUrl.replace(/\/$/, "")}/${encodeURIComponent(cfg.casa)}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json", "User-Agent": "Kodra-Gestion/1.0" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = (await r.json()) as { compra?: number | string; venta?: number | string };
    const compra = new D(j.compra ?? 0);
    const venta = new D(j.venta ?? 0);
    if (!venta.gt(0) || !compra.gt(0)) throw new Error("Respuesta sin valores válidos");
    return { compra, venta, casa: cfg.casa };
  } finally {
    clearTimeout(t);
  }
}

/** Actualiza la cotización de hoy desde el servicio público (no pisa una carga manual del día). */
export async function actualizarCotizacionAutomatica(actor: Actor) {
  const fecha = hoy();
  const existente = await prisma.cotizacion.findUnique({ where: { fecha: aDate(fecha) } });
  if (existente?.fuente === "MANUAL") return { omitida: true, cotizacion: existente };
  const v = await descargarCotizacion();
  const c = await prisma.cotizacion.upsert({
    where: { fecha: aDate(fecha) },
    create: { fecha: aDate(fecha), compra: v.compra, venta: v.venta, casa: v.casa, fuente: "AUTOMATICA" },
    update: { compra: v.compra, venta: v.venta, casa: v.casa, fuente: "AUTOMATICA", cargadaPorId: null },
  });
  await auditar(actor, "cotizacion.automatica", "Cotizacion", fecha, { compra: v.compra.toString(), venta: v.venta.toString(), casa: v.casa });
  return { omitida: false, cotizacion: c };
}

export async function cargarCotizacionManual(fecha: ISODate, compra: string, venta: string, actor: Actor) {
  if (new D(venta).lte(0) || new D(compra).lte(0)) throw new ErrorNegocio("Los valores deben ser mayores a cero.");
  const cfg = await getConfig("cotizacion");
  const c = await prisma.cotizacion.upsert({
    where: { fecha: aDate(fecha) },
    create: { fecha: aDate(fecha), compra, venta, casa: cfg.casa, fuente: "MANUAL", cargadaPorId: actor.id },
    update: { compra, venta, fuente: "MANUAL", cargadaPorId: actor.id },
  });
  await auditar(actor, "cotizacion.manual", "Cotizacion", fecha, { compra, venta });
  return c;
}

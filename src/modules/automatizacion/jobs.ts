/**
 * Procesos programados (RF-AUT-01..03). Cada ejecución queda en JobRun y toma un
 * advisory lock de Postgres para que nunca corran dos instancias a la vez.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getConfig } from "@/lib/config";
import { ACTOR_SISTEMA, type Actor } from "@/lib/auditoria";
import { emailsSocios, enviarEmail, escapeHtml, plantillaHtml } from "@/lib/email";
import { aDate, formatFecha, formatFechaHora, hoy, lunesDe, sumarDias } from "@/lib/fechas";
import { D, dec, formatMonto } from "@/lib/dinero";
import { actualizarCotizacionAutomatica } from "@/modules/cotizacion/servicio";
import { generarMensualidades, suscripcionesARevisar } from "@/modules/planes/servicio";
import { costosSinCargar, renovacionesProximas } from "@/modules/servicios/servicio";
import { chequearPendientes, duracionTexto } from "@/modules/monitoreo/servicio";

export const JOBS = {
  diario: "Tarea diaria (cotización, mensualidades y alertas)",
  monitores: "Monitores de disponibilidad y SSL",
  semanal: "Resumen ejecutivo semanal",
  limpieza: "Limpieza de sesiones y tokens vencidos",
} as const;
export type NombreJob = keyof typeof JOBS;

function claveLock(nombre: string) {
  let h = 0;
  for (const c of `kodra:${nombre}`) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return h;
}

/** Ejecuta con lock y registro. Si otra instancia lo está corriendo, se omite. */
export async function ejecutarJob<T>(nombre: NombreJob, fn: () => Promise<T>, opts: { registrar?: boolean } = {}): Promise<{ omitido: boolean; resultado?: T; error?: string }> {
  const k = claveLock(nombre);
  const [{ ok }] = await prisma.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_lock(${k}) AS ok`;
  if (!ok) return { omitido: true };
  const registrar = opts.registrar ?? true;
  const run = registrar ? await prisma.jobRun.create({ data: { nombre } }) : null;
  try {
    const resultado = await fn();
    if (run) await prisma.jobRun.update({ where: { id: run.id }, data: { fin: new Date(), ok: true, detalle: JSON.parse(JSON.stringify(resultado ?? null)) as Prisma.InputJsonValue } });
    return { omitido: false, resultado };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error(`[job ${nombre}]`, e);
    if (run) await prisma.jobRun.update({ where: { id: run.id }, data: { fin: new Date(), ok: false, detalle: { error } } });
    return { omitido: false, error };
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${k})`;
  }
}

// ---- RF-AUT-01 ---------------------------------------------------------------------
export async function tareaDiaria(actor: Actor = ACTOR_SISTEMA) {
  const res: Record<string, unknown> = {};
  try {
    const c = await actualizarCotizacionAutomatica(actor);
    res.cotizacion = c.omitida ? "omitida (carga manual del día)" : `actualizada: ${c.cotizacion.venta}`;
  } catch (e) {
    res.cotizacion = `error: ${e instanceof Error ? e.message : e}`;
  }
  try {
    res.mensualidades = await generarMensualidades(actor);
  } catch (e) {
    res.mensualidades = `error: ${e instanceof Error ? e.message : e}`;
  }
  res.alertas = await enviarAlertasDiarias();
  return res;
}

async function enviarAlertasDiarias() {
  const cfg = await getConfig("alertas");
  const h = hoy();
  const limite = sumarDias(h, cfg.diasPorVencer);
  const [vencidos, porVencer, renov, costos, revisar] = await Promise.all([
    prisma.cobro.findMany({ where: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { lt: aDate(h) } }, include: { proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } } }, orderBy: { fechaVencimiento: "asc" }, take: 50 }),
    prisma.cobro.findMany({ where: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { gte: aDate(h), lte: aDate(limite) } }, include: { proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } } }, orderBy: { fechaVencimiento: "asc" }, take: 50 }),
    renovacionesProximas(),
    costosSinCargar(),
    suscripcionesARevisar(),
  ]);
  const total = vencidos.length + porVencer.length + renov.length + costos.length + revisar.length;
  if (!total) return { enviado: false, motivo: "sin novedades" };
  const fila = (c: (typeof vencidos)[number]) => `<li>${escapeHtml(c.proyecto.cliente.nombre)} · ${escapeHtml(c.proyecto.nombre)} — ${escapeHtml(c.descripcion)}: <b>${formatMonto(dec(c.monto).sub(dec(c.montoPagado)), c.moneda)}</b> (vence ${formatFecha(c.fechaVencimiento)})</li>`;
  const bloques = [
    vencidos.length && `<h3 style="color:#FCA5A5;font-size:14px">Cobros vencidos (${vencidos.length})</h3><ul>${vencidos.map(fila).join("")}</ul>`,
    porVencer.length && `<h3 style="font-size:14px">Por vencer en ${cfg.diasPorVencer} días (${porVencer.length})</h3><ul>${porVencer.map(fila).join("")}</ul>`,
    renov.length && `<h3 style="font-size:14px">Renovaciones próximas (${renov.length})</h3><ul>${renov.map((r) => `<li>${escapeHtml(r.proyecto.nombre)} — ${escapeHtml(r.descripcion)}: ${formatFecha(r.vencimiento)}</li>`).join("")}</ul>`,
    costos.length && `<h3 style="font-size:14px">Costos variables sin cargar este mes (${costos.length})</h3><ul>${costos.map((c) => `<li>${escapeHtml(c.proyecto.nombre)} — ${escapeHtml(c.nombre)}</li>`).join("")}</ul>`,
    revisar.length && `<h3 style="font-size:14px">Tarifas de planes para revisar (${revisar.length})</h3><ul>${revisar.map((x) => `<li>${escapeHtml(x.s.proyecto.nombre)} — ${escapeHtml(x.s.plan.nombre)} (desde ${formatFecha(x.revisarEl)})</li>`).join("")}</ul>`,
  ].filter(Boolean);
  const ok = await enviarEmail(await emailsSocios(), `Kodra · Alertas del ${formatFecha(h)}`, plantillaHtml("Para atender hoy", `${bloques.join("")}<p><a style="color:#1CE09A" href="${env.appUrl}/">Abrir el panel</a></p>`), "alertas.diarias");
  return { enviado: ok, vencidos: vencidos.length, porVencer: porVencer.length, renovaciones: renov.length, costosSinCargar: costos.length, tarifasARevisar: revisar.length };
}

// ---- RF-AUT-02 ---------------------------------------------------------------------
export async function tareaMonitores() {
  return chequearPendientes();
}

// ---- Limpieza ------------------------------------------------------------------------
export async function tareaLimpieza() {
  const ahora = new Date();
  const [s, t, r, l, j] = await Promise.all([
    prisma.session.deleteMany({ where: { expiraAt: { lt: ahora } } }),
    prisma.oneTimeToken.deleteMany({ where: { expiraAt: { lt: new Date(ahora.getTime() - 30 * 86400000) } } }),
    prisma.rateLimitBucket.deleteMany({ where: { ventanaInicio: { lt: new Date(ahora.getTime() - 2 * 86400000) } } }),
    prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(ahora.getTime() - 180 * 86400000) } } }),
    prisma.jobRun.deleteMany({ where: { nombre: "monitores", inicio: { lt: new Date(ahora.getTime() - 3 * 86400000) } } }),
  ]);
  return { sesiones: s.count, tokens: t.count, rateLimit: r.count, intentosLogin: l.count, ejecucionesMonitores: j.count };
}

// ---- RF-AUT-03 ---------------------------------------------------------------------
/** Semana anterior completa (lunes a domingo) respecto de la fecha dada. */
export function semanaAnterior(ref = hoy()) {
  const lunes = sumarDias(lunesDe(ref), -7);
  return { desde: lunes, hasta: sumarDias(lunes, 6) };
}

export async function construirResumenSemanal(rango = semanaAnterior()) {
  const { desde, hasta } = rango;
  const h = hoy();
  const finExcl = new Date(aDate(sumarDias(hasta, 1)));
  const [items, gastosCargados, vencidos, proximos, renov, incidentes] = await Promise.all([
    prisma.pagoItem.findMany({ where: { pago: { anulado: false, fecha: { gte: aDate(desde), lte: aDate(hasta) } } }, include: { cobro: { select: { proyecto: { select: { nombre: true } } } } } }),
    prisma.movimientoFinanciero.findMany({ where: { tipo: "SALIDA", createdAt: { gte: aDate(desde), lt: finExcl } }, include: { categoria: { select: { nombre: true } } }, orderBy: { fecha: "asc" } }),
    prisma.cobro.findMany({ where: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { lt: aDate(h) } }, include: { proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } } }, orderBy: { fechaVencimiento: "asc" } }),
    prisma.cobro.findMany({ where: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { gte: aDate(h), lte: aDate(sumarDias(h, 7)) } }, include: { proyecto: { select: { nombre: true, cliente: { select: { nombre: true } } } } }, orderBy: { fechaVencimiento: "asc" } }),
    renovacionesProximas(14),
    prisma.incidenteMonitor.findMany({ where: { inicio: { gte: aDate(desde), lt: finExcl } }, include: { monitor: { select: { nombre: true, proyecto: { select: { nombre: true } } } } }, orderBy: { inicio: "asc" } }),
  ]);
  const cobrado = items.reduce((a, i) => a.add(dec(i.montoLocal)), new D(0));
  const porProyecto = new Map<string, InstanceType<typeof D>>();
  for (const i of items) porProyecto.set(i.cobro.proyecto.nombre, (porProyecto.get(i.cobro.proyecto.nombre) ?? new D(0)).add(dec(i.montoLocal)));
  const gastos = gastosCargados.reduce((a, g) => a.add(g.montoLocal ? dec(g.montoLocal) : g.moneda === "ARS" ? dec(g.monto) : new D(0)), new D(0));
  const saldo = (c: (typeof vencidos)[number]) => dec(c.monto).sub(dec(c.montoPagado));
  const vencidoARS = vencidos.filter((c) => c.moneda === "ARS").reduce((a, c) => a.add(saldo(c)), new D(0));
  const vencidoUSD = vencidos.filter((c) => c.moneda === "USD").reduce((a, c) => a.add(saldo(c)), new D(0));

  const titulo = `Resumen semanal · ${formatFecha(desde)} al ${formatFecha(hasta)}`;
  const kpi = (t: string, v: string, color = "#F8FAFC") => `<td style="padding:10px;border:1px solid #262B32;border-radius:10px;width:33%"><div style="font-size:11px;color:#94A3B8;text-transform:uppercase">${t}</div><div style="font-size:18px;font-weight:700;color:${color}">${v}</div></td>`;
  const lista = (xs: string[], vacio: string) => (xs.length ? `<ul style="padding-left:18px">${xs.join("")}</ul>` : `<p style="color:#64748B">${vacio}</p>`);
  const html = plantillaHtml(
    titulo,
    `<table width="100%" cellspacing="6"><tr>${kpi("Cobrado", formatMonto(cobrado, "ARS"), "#1CE09A")}${kpi("Gastos cargados", formatMonto(gastos, "ARS"))}${kpi("Vencido", [vencidoARS.gt(0) ? formatMonto(vencidoARS, "ARS") : null, vencidoUSD.gt(0) ? formatMonto(vencidoUSD, "USD") : null].filter(Boolean).join(" + ") || "$ 0,00", vencidos.length ? "#FCA5A5" : "#F8FAFC")}</tr></table>
<h3 style="font-size:14px">Cobrado por proyecto</h3>${lista([...porProyecto].sort((a, b) => b[1].cmp(a[1])).map(([n, v]) => `<li>${escapeHtml(n)}: <b>${formatMonto(v, "ARS")}</b></li>`), "Sin cobros en la semana.")}
<h3 style="font-size:14px">Gastos cargados</h3>${lista(gastosCargados.map((g) => `<li>${formatFecha(g.fecha)} · ${escapeHtml(g.categoria.nombre)} — ${escapeHtml(g.descripcion)}: ${formatMonto(g.monto, g.moneda)}</li>`), "Sin gastos cargados.")}
<h3 style="font-size:14px;color:#FCA5A5">Cobros vencidos (${vencidos.length})</h3>${lista(vencidos.slice(0, 30).map((c) => `<li>${escapeHtml(c.proyecto.cliente.nombre)} · ${escapeHtml(c.descripcion)}: ${formatMonto(saldo(c), c.moneda)} (venció ${formatFecha(c.fechaVencimiento)})</li>`), "Sin cobros vencidos. 🎉")}
<h3 style="font-size:14px">Próximos vencimientos (7 días)</h3>${lista([...proximos.map((c) => `<li>${formatFecha(c.fechaVencimiento)} · ${escapeHtml(c.proyecto.cliente.nombre)} — ${escapeHtml(c.descripcion)}: ${formatMonto(saldo(c), c.moneda)}</li>`), ...renov.map((r) => `<li>${formatFecha(r.vencimiento)} · Renovación ${escapeHtml(r.proyecto.nombre)} — ${escapeHtml(r.descripcion)}</li>`)], "Sin vencimientos próximos.")}
<h3 style="font-size:14px">Incidentes técnicos</h3>${lista(incidentes.map((i) => `<li>${formatFechaHora(i.inicio)} · ${escapeHtml(i.monitor.proyecto.nombre)} (${escapeHtml(i.monitor.nombre)}) — ${escapeHtml(i.causa ?? "caída")}${i.duracionSeg != null ? ` · ${duracionTexto(i.duracionSeg)}` : " · en curso"}</li>`), "Sin incidentes. Todo en línea.")}
<p><a style="color:#1CE09A" href="${env.appUrl}/">Abrir el panel</a></p>`
  );
  return {
    titulo,
    html,
    datos: { desde, hasta, cobrado: cobrado.toFixed(2), gastos: gastos.toFixed(2), vencidos: vencidos.length, proximos: proximos.length + renov.length, incidentes: incidentes.length },
  };
}

export async function tareaSemanal() {
  const r = await construirResumenSemanal();
  const ok = await enviarEmail(await emailsSocios(), `Kodra · ${r.titulo}`, r.html, "resumen.semanal");
  return { ...r.datos, enviado: ok };
}


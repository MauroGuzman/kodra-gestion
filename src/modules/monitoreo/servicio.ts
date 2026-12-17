/**
 * Monitoreo de disponibilidad y SSL (RF-MON-01..05, RF-AUT-02).
 * Un chequeo: GET con timeout → estado, código HTTP, latencia, error y, para
 * https, vencimiento del certificado. Tras N fallos consecutivos se abre un
 * incidente y se notifica a los socios; al restablecerse se cierra con su duración.
 */
import tls from "node:tls";
import type { EstadoMonitor, Monitor } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { fetchSeguro, validarUrlPublica } from "@/lib/red";
import { ACTOR_SISTEMA, bitacora, type Actor } from "@/lib/auditoria";
import { emailsSocios, enviarEmail, escapeHtml, plantillaHtml } from "@/lib/email";
import { formatFechaHora } from "@/lib/fechas";

export type ResultadoChequeo = { ok: boolean; httpStatus: number | null; latenciaMs: number | null; error: string | null; sslVenceAt?: Date | null; sslEmisor?: string | null };

function certificado(host: string, puerto: number, timeoutMs: number): Promise<{ vence: Date; emisor: string | null } | null> {
  return new Promise((resolve) => {
    const s = tls.connect({ host, port: puerto, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
      const c = s.getPeerCertificate();
      s.end();
      if (!c || !c.valid_to) return resolve(null);
      const emisor = (c.issuer && (c.issuer.O || c.issuer.CN)) || null;
      resolve({ vence: new Date(c.valid_to), emisor: Array.isArray(emisor) ? emisor[0] : emisor });
    });
    s.on("error", () => resolve(null));
    s.on("timeout", () => {
      s.destroy();
      resolve(null);
    });
  });
}

export async function ejecutarChequeo(m: Pick<Monitor, "url" | "textoEsperado">): Promise<ResultadoChequeo> {
  const cfg = await getConfig("monitoreo");
  const timeoutMs = cfg.timeoutSeg * 1000;
  const inicio = performance.now();
  let r: ResultadoChequeo;
  try {
    const res = await fetchSeguro(m.url, { timeoutMs, maxBytes: 3_000_000 });
    const latenciaMs = Math.round(performance.now() - inicio);
    if (res.status >= 400) r = { ok: false, httpStatus: res.status, latenciaMs, error: `Respuesta HTTP ${res.status}` };
    else if (m.textoEsperado && !res.body.toString("utf8").includes(m.textoEsperado)) r = { ok: false, httpStatus: res.status, latenciaMs, error: `No se encontró el texto esperado "${m.textoEsperado}"` };
    else r = { ok: true, httpStatus: res.status, latenciaMs, error: null };
  } catch (e) {
    const msg = e instanceof Error ? (e.name === "AbortError" ? `Tiempo de espera agotado (${cfg.timeoutSeg} s)` : e.message) : "Error desconocido";
    r = { ok: false, httpStatus: null, latenciaMs: null, error: msg.slice(0, 300) };
  }
  try {
    const u = await validarUrlPublica(m.url);
    if (u.protocol === "https:") {
      const c = await certificado(u.hostname, Number(u.port || 443), timeoutMs);
      if (c) {
        r.sslVenceAt = c.vence;
        r.sslEmisor = c.emisor;
      }
    }
  } catch {
    /* sin datos de SSL */
  }
  return r;
}

/** Ejecuta, persiste y gestiona incidentes para un monitor. */
export async function chequearMonitor(id: string, actor: Actor = ACTOR_SISTEMA) {
  const m = await prisma.monitor.findUniqueOrThrow({ where: { id }, include: { proyecto: { select: { id: true, nombre: true } } } });
  const r = await ejecutarChequeo(m);
  const ahora = new Date();
  const estado = r.ok ? "EN_LINEA" : "CAIDO";
  const fallos = r.ok ? 0 : m.fallosConsecutivos + 1;
  // El monitor sólo pasa a CAÍDO al alcanzar el umbral; antes conserva su estado.
  const nuevoEstado: EstadoMonitor = r.ok ? "EN_LINEA" : fallos >= m.umbralFallos ? "CAIDO" : m.estado === "CAIDO" ? "CAIDO" : m.estado;

  let abrir = false;
  let cerrar: { inicio: Date; duracionSeg: number } | null = null;
  await prisma.$transaction(async (tx) => {
    await tx.chequeoMonitor.create({ data: { monitorId: m.id, estado, httpStatus: r.httpStatus, latenciaMs: r.latenciaMs, error: r.error } });
    await tx.monitor.update({
      where: { id: m.id },
      data: {
        estado: nuevoEstado,
        fallosConsecutivos: fallos,
        ultimoChequeo: ahora,
        proximoChequeo: new Date(ahora.getTime() + m.intervaloMinutos * 60_000),
        ...(r.sslVenceAt !== undefined ? { sslVenceAt: r.sslVenceAt, sslEmisor: r.sslEmisor ?? null } : {}),
      },
    });
    const abierto = await tx.incidenteMonitor.findFirst({ where: { monitorId: m.id, fin: null } });
    if (!r.ok && fallos >= m.umbralFallos && !abierto) {
      await tx.incidenteMonitor.create({ data: { monitorId: m.id, inicio: ahora, causa: r.error } });
      await bitacora(m.proyectoId, "CAIDA", `Caída detectada en "${m.nombre}" (${r.error ?? "sin respuesta"}) tras ${fallos} fallos consecutivos`, actor, undefined, tx);
      abrir = true;
    }
    if (r.ok && abierto) {
      const duracionSeg = Math.round((ahora.getTime() - abierto.inicio.getTime()) / 1000);
      await tx.incidenteMonitor.update({ where: { id: abierto.id }, data: { fin: ahora, duracionSeg } });
      await bitacora(m.proyectoId, "RESTABLECIDO", `"${m.nombre}" restablecido · caída de ${duracionTexto(duracionSeg)}`, actor, undefined, tx);
      cerrar = { inicio: abierto.inicio, duracionSeg };
    }
  });

  if (abrir || cerrar) {
    const para = await emailsSocios();
    const c = cerrar as { inicio: Date; duracionSeg: number } | null;
    const asunto = abrir ? `🔴 Caída: ${m.nombre} (${m.proyecto.nombre})` : `🟢 Restablecido: ${m.nombre} (${m.proyecto.nombre})`;
    const cuerpo = abrir
      ? `<p>El monitor <b>${escapeHtml(m.nombre)}</b> del proyecto <b>${escapeHtml(m.proyecto.nombre)}</b> está caído.</p><p>URL: ${escapeHtml(m.url)}<br>Motivo: ${escapeHtml(r.error ?? "sin respuesta")}<br>Detectado: ${formatFechaHora(ahora)}</p>`
      : `<p>El monitor <b>${escapeHtml(m.nombre)}</b> del proyecto <b>${escapeHtml(m.proyecto.nombre)}</b> volvió a estar en línea.</p><p>Inicio de la caída: ${formatFechaHora(c!.inicio)}<br>Duración: ${duracionTexto(c!.duracionSeg)}</p>`;
    const enviado = await enviarEmail(para, asunto, plantillaHtml(asunto, cuerpo), abrir ? "MONITOR_CAIDA" : "MONITOR_RESTABLECIDO");
    if (abrir && enviado) await prisma.incidenteMonitor.updateMany({ where: { monitorId: m.id, fin: null }, data: { notificado: true } });
  }
  return { ...r, estado: nuevoEstado };
}

/** Llamado por el worker cada minuto. */
export async function chequearPendientes(limite = 25) {
  const pendientes = await prisma.monitor.findMany({ where: { pausado: false, proximoChequeo: { lte: new Date() } }, select: { id: true }, orderBy: { proximoChequeo: "asc" }, take: limite });
  let caidos = 0;
  for (let i = 0; i < pendientes.length; i += 5) {
    const lote = await Promise.allSettled(pendientes.slice(i, i + 5).map((p) => chequearMonitor(p.id)));
    caidos += lote.filter((x) => x.status === "fulfilled" && x.value.estado === "CAIDO").length;
  }
  // Retención: historial de 90 días.
  await prisma.chequeoMonitor.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 90 * 86400000) } } });
  return { chequeados: pendientes.length, caidos };
}

export function duracionTexto(seg: number): string {
  if (seg < 60) return `${seg} s`;
  const min = Math.round(seg / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${min % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

export type Tramo = { desde: Date; estado: "ok" | "parcial" | "caido" | "sin"; disponibilidad: number | null; chequeos: number };

/** Disponibilidad de las últimas 24 h en 24 tramos de una hora + latencia promedio. */
export async function resumen24h(monitorIds: string[]) {
  const desde = new Date(Date.now() - 24 * 3600_000);
  const chequeos = monitorIds.length
    ? await prisma.chequeoMonitor.findMany({ where: { monitorId: { in: monitorIds }, createdAt: { gte: desde } }, select: { monitorId: true, estado: true, latenciaMs: true, createdAt: true } })
    : [];
  const out = new Map<string, { tramos: Tramo[]; disponibilidad: number | null; latenciaProm: number | null; total: number }>();
  for (const id of monitorIds) {
    const propios = chequeos.filter((c) => c.monitorId === id);
    const tramos: Tramo[] = [];
    for (let i = 0; i < 24; i++) {
      const a = new Date(desde.getTime() + i * 3600_000);
      const b = new Date(a.getTime() + 3600_000);
      const en = propios.filter((c) => c.createdAt >= a && c.createdAt < b);
      const ok = en.filter((c) => c.estado === "EN_LINEA").length;
      const disp = en.length ? ok / en.length : null;
      tramos.push({ desde: a, chequeos: en.length, disponibilidad: disp, estado: disp === null ? "sin" : disp === 1 ? "ok" : disp === 0 ? "caido" : "parcial" });
    }
    const ok = propios.filter((c) => c.estado === "EN_LINEA");
    const lat = ok.filter((c) => c.latenciaMs != null);
    out.set(id, {
      tramos,
      total: propios.length,
      disponibilidad: propios.length ? (ok.length / propios.length) * 100 : null,
      latenciaProm: lat.length ? Math.round(lat.reduce((s, c) => s + (c.latenciaMs ?? 0), 0) / lat.length) : null,
    });
  }
  return out;
}

export function diasSsl(d: Date | null): number | null {
  return d ? Math.floor((d.getTime() - Date.now()) / 86400000) : null;
}

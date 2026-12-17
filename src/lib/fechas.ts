/**
 * Fechas de negocio. Las fechas "de calendario" (vencimientos, acreditaciones,
 * movimientos) se manejan como cadenas ISO "AAAA-MM-DD" y se guardan en columnas
 * DATE (Prisma las devuelve como Date a las 00:00 UTC). "Hoy" se calcula siempre en
 * la zona horaria del estudio (por defecto America/Argentina/Tucuman).
 */
import { env } from "./env";

export type ISODate = string; // AAAA-MM-DD
export type Periodo = string; // AAAA-MM

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_CORTOS = ["L", "M", "M", "J", "V", "S", "D"];
export const NOMBRES_DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function zona(): string {
  return env.timezone;
}

/** Fecha de hoy (AAAA-MM-DD) en la zona del estudio. */
export function hoy(now = new Date(), tz = zona()): ISODate {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}

/** Hora local HH:mm en la zona del estudio. */
export function horaLocal(now = new Date(), tz = zona()): string {
  return new Intl.DateTimeFormat("es-AR", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}

export function periodoActual(now = new Date()): Periodo {
  return hoy(now).slice(0, 7);
}

export function esISODate(s: unknown): s is ISODate {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function esPeriodo(s: unknown): s is Periodo {
  return typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/** Convierte AAAA-MM-DD a Date (00:00 UTC) para columnas DATE. */
export function aDate(iso: ISODate): Date {
  if (!esISODate(iso)) throw new Error(`Fecha inválida: ${iso}`);
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Convierte un Date de columna DATE a AAAA-MM-DD. */
export function aISO(d: Date | null | undefined): ISODate | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

export function sumarDias(iso: ISODate, dias: number): ISODate {
  const d = aDate(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function sumarMeses(iso: ISODate, meses: number): ISODate {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, ultimo));
  return target.toISOString().slice(0, 10);
}

export function diffDias(desde: ISODate, hasta: ISODate): number {
  return Math.round((aDate(hasta).getTime() - aDate(desde).getTime()) / 86_400_000);
}

/** Rango [desde, hasta] inclusive del mes calendario (día 1 al último día). */
export function rangoMes(periodo: Periodo): { desde: ISODate; hasta: ISODate; hastaExclusivo: ISODate } {
  if (!esPeriodo(periodo)) throw new Error(`Período inválido: ${periodo}`);
  const [y, m] = periodo.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const desde = `${periodo}-01`;
  const hasta = `${periodo}-${String(ultimo).padStart(2, "0")}`;
  return { desde, hasta, hastaExclusivo: sumarDias(hasta, 1) };
}

/** Filtro Prisma para una columna DATE dentro del mes. */
export function filtroMes(periodo: Periodo) {
  const r = rangoMes(periodo);
  return { gte: aDate(r.desde), lt: aDate(r.hastaExclusivo) };
}

export function moverPeriodo(periodo: Periodo, delta: number): Periodo {
  return sumarMeses(`${periodo}-01`, delta).slice(0, 7);
}

export function nombrePeriodo(periodo: Periodo): string {
  const [y, m] = periodo.split("-").map(Number);
  return `${MESES[m - 1]} ${y}`;
}

export function nombrePeriodoCap(periodo: Periodo): string {
  const s = nombrePeriodo(periodo);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Aclaración explícita exigida por RF-COB-11 / RF-FIN. */
export function aclaracionMes(periodo: Periodo): string {
  const r = rangoMes(periodo);
  return `Mes calendario: del ${formatFecha(r.desde)} al ${formatFecha(r.hasta)} (ambos inclusive).`;
}

/** dd/mm/aaaa a partir de AAAA-MM-DD o Date de columna DATE. */
export function formatFecha(v: ISODate | Date | null | undefined): string {
  if (!v) return "—";
  const iso = typeof v === "string" ? v : v.toISOString().slice(0, 10);
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatFechaLarga(v: ISODate | Date): string {
  const iso = typeof v === "string" ? v : v.toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(aDate(iso));
}

/** Fecha y hora local de un instante (timestamps técnicos). */
export function formatFechaHora(d: Date | null | undefined, tz = zona()): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: tz,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Lunes (AAAA-MM-DD) de la semana que contiene la fecha. */
export function lunesDe(iso: ISODate): ISODate {
  const d = aDate(iso);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = lunes
  return sumarDias(iso, -dow);
}

/** 0 = lunes ... 6 = domingo */
export function diaSemana(iso: ISODate): number {
  return (aDate(iso).getUTCDay() + 6) % 7;
}

export function diasSemana(lunes: ISODate): ISODate[] {
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

export const LETRAS_DIAS = DIAS_CORTOS;

export function maxISO(a: ISODate, b: ISODate): ISODate {
  return a > b ? a : b;
}
export function minISO(a: ISODate, b: ISODate): ISODate {
  return a < b ? a : b;
}

/**
 * Dinero: parseo de formatos locales (RF-COB-12), formateo es-AR y aritmética exacta
 * con Prisma.Decimal (decimal.js). Nunca usar float para sumar montos.
 */
import { Prisma } from "@prisma/client";

export const D = Prisma.Decimal;
export type Dec = Prisma.Decimal;
export type MonedaT = "ARS" | "USD";

export function dec(v: Prisma.Decimal.Value | null | undefined): Dec {
  if (v === null || v === undefined || v === "") return new D(0);
  return new D(v);
}

/**
 * Acepta "150.000", "1.234,56", "1234.56", "1234,56", "1,234.56", "$ 1.500", "USD 20".
 * Regla: si aparecen punto y coma, el último separador es el decimal. Si sólo hay puntos
 * y forman grupos de 3 (150.000 / 1.234.567) son miles; si no, el punto es decimal.
 * La coma sola siempre es decimal (convención argentina).
 */
export function parseImporte(input: string | number | null | undefined): Dec | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? new D(input) : null;
  let s = input.trim().replace(/^(ARS|USD|U\$S|US\$|\$)\s*/i, "").replace(/\s+/g, "");
  if (!s) return null;
  let neg = false;
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normal: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const decSep = lastDot > lastComma ? "." : ",";
    const milSep = decSep === "." ? "," : ".";
    const [ent, ...resto] = s.split(decSep);
    if (resto.length !== 1) return null;
    if (!new RegExp(`^\\d{1,3}(\\${milSep}\\d{3})*$`).test(ent)) return null;
    normal = ent.split(milSep).join("") + "." + resto[0];
  } else if (lastDot >= 0) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) normal = s.replace(/\./g, "");
    else if (/^\d*\.\d+$/.test(s)) normal = s;
    else return null;
  } else if (lastComma >= 0) {
    if (/^\d*,\d+$/.test(s)) normal = s.replace(",", ".");
    else if (/^\d{1,3}(,\d{3})+$/.test(s)) return null; // ambiguo: "1,234"
    else return null;
  } else {
    normal = s;
  }
  if (!/^\d*\.?\d*$/.test(normal) || normal === "." || normal === "") return null;
  const v = new D(normal);
  if (v.decimalPlaces() > 2) return null;
  return neg ? v.neg() : v;
}

const fmtCache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number) {
  const k = `${min}-${max}`;
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.NumberFormat("es-AR", { minimumFractionDigits: min, maximumFractionDigits: max });
    fmtCache.set(k, f);
  }
  return f;
}

/** 1234.5 -> "1.234,50" */
export function formatNumero(v: Prisma.Decimal.Value | null | undefined, decimales = 2): string {
  const d = dec(v);
  return nf(decimales, decimales).format(Number(d.toFixed(decimales)));
}

/** Formato monetario: "$ 150.000,00" o "US$ 1.200,00" */
export function formatMonto(v: Prisma.Decimal.Value | null | undefined, moneda: MonedaT = "ARS", opts?: { sinDecimales?: boolean }): string {
  const d = dec(v);
  const s = formatNumero(d.abs(), opts?.sinDecimales ? 0 : 2);
  const simbolo = moneda === "USD" ? "US$" : "$";
  return `${d.isNeg() ? "-" : ""}${simbolo} ${s}`;
}

export function formatCotizacion(v: Prisma.Decimal.Value | null | undefined): string {
  return formatNumero(v, 2);
}

export function redondear(v: Dec): Dec {
  return v.toDecimalPlaces(2, D.ROUND_HALF_UP);
}

/** Convierte a moneda local (ARS) según cotización (ARS por USD). */
export function aLocal(monto: Dec, moneda: MonedaT, cotizacion: Dec | null): Dec {
  if (moneda === "ARS") return redondear(monto);
  if (!cotizacion) throw new Error("Falta cotización para convertir USD a moneda local");
  return redondear(monto.mul(cotizacion));
}

export function sumar(vals: Array<Prisma.Decimal.Value | null | undefined>): Dec {
  return vals.reduce<Dec>((acc, v) => acc.add(dec(v)), new D(0));
}

/** Totales por moneda: { ARS: Dec, USD: Dec } */
export function totalesPorMoneda<T>(items: T[], monto: (i: T) => Prisma.Decimal.Value, moneda: (i: T) => MonedaT) {
  const out: Record<MonedaT, Dec> = { ARS: new D(0), USD: new D(0) };
  for (const i of items) out[moneda(i)] = out[moneda(i)].add(dec(monto(i)));
  return out;
}

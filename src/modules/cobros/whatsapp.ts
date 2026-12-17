/** Enlaces wa.me con mensaje prearmado (RF-COB-08). */
import { getConfig } from "@/lib/config";
import { formatFecha } from "@/lib/fechas";
import { dec, formatMonto, type MonedaT } from "@/lib/dinero";
import { env } from "@/lib/env";
import { numeroDocumento } from "./pdf";

function rellenar(plantilla: string, vars: Record<string, string>) {
  return plantilla.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

export function numeroWhatsapp(n?: string | null): string | null {
  const d = (n ?? "").replace(/\D/g, "");
  return d.length >= 8 ? d : null;
}

export async function enlaceRecordatorio(c: {
  descripcion: string;
  monto: unknown;
  montoPagado: unknown;
  moneda: MonedaT;
  fechaVencimiento: Date;
  proyecto: { nombre: string; cliente: { nombre: string; whatsapp: string | null } };
}): Promise<string | null> {
  const tel = numeroWhatsapp(c.proyecto.cliente.whatsapp);
  if (!tel) return null;
  const cfg = await getConfig("whatsapp");
  const saldo = dec(c.monto as string).sub(dec(c.montoPagado as string));
  const msg = rellenar(cfg.plantillaRecordatorio, {
    cliente: c.proyecto.cliente.nombre,
    proyecto: c.proyecto.nombre,
    concepto: c.descripcion,
    monto: formatMonto(saldo, c.moneda),
    vencimiento: formatFecha(c.fechaVencimiento),
  });
  return `https://wa.me/${tel}?text=${encodeURIComponent(msg)}`;
}

export async function enlaceRecibo(numero: number, monto: string, cliente: { nombre: string; whatsapp: string | null }): Promise<string | null> {
  const tel = numeroWhatsapp(cliente.whatsapp);
  if (!tel) return null;
  const cfg = await getConfig("whatsapp");
  const msg = rellenar(cfg.plantillaRecibo, { cliente: cliente.nombre, numero: numeroDocumento(numero), monto, enlace: `${env.appUrl}/portal` });
  return `https://wa.me/${tel}?text=${encodeURIComponent(msg)}`;
}

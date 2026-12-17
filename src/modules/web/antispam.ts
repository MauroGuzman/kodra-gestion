/** Anti-spam del formulario público (RF-WEB-05): campo trampa + sello de tiempo firmado. */
import { createHmac } from "node:crypto";
import { env } from "@/lib/env";
import { igualSeguro, sha256 } from "@/lib/cripto";

const MIN_SEG = 3;
const MAX_SEG = 2 * 3600;

function firma(ts: string) {
  return createHmac("sha256", env.encryptionKey).update(`contacto:${ts}`).digest("base64url").slice(0, 32);
}

export function selloFormulario(): string {
  const ts = String(Date.now());
  return `${ts}.${firma(ts)}`;
}

export function validarSello(sello: unknown): "ok" | "rapido" | "vencido" | "invalido" {
  if (typeof sello !== "string") return "invalido";
  const [ts, f] = sello.split(".");
  if (!ts || !f || !/^\d+$/.test(ts) || !igualSeguro(f, firma(ts))) return "invalido";
  const seg = (Date.now() - Number(ts)) / 1000;
  if (seg < MIN_SEG) return "rapido";
  if (seg > MAX_SEG) return "vencido";
  return "ok";
}

/** La IP se guarda sólo como hash con sal (privacidad). */
export function hashIp(ip: string) {
  return sha256(`${env.encryptionKey}:${ip}`).slice(0, 32);
}

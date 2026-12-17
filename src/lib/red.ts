/**
 * Peticiones salientes seguras (favicons, monitores): sólo http/https, bloqueo de
 * redes privadas (anti-SSRF), timeout y tamaño máximo.
 */
import { lookup } from "node:dns/promises";
import net from "node:net";

function ipPrivada(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

export async function validarUrlPublica(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error("URL inválida");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Sólo se permiten URLs http o https");
  if (process.env.PERMITIR_RED_PRIVADA === "true") return u;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) throw new Error("Host no permitido");
  const ips = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (ips.some((i) => ipPrivada(i.address))) throw new Error("La URL apunta a una red privada");
  return u;
}

export async function fetchSeguro(raw: string, opts: { timeoutMs?: number; maxBytes?: number; metodo?: string; redirecciones?: number } = {}) {
  const { timeoutMs = 10_000, maxBytes = 2_000_000, redirecciones = 5 } = opts;
  let url = await validarUrlPublica(raw);
  for (let i = 0; i <= redirecciones; i++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: opts.metodo ?? "GET",
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "User-Agent": "KodraMonitor/1.0 (+gestion)", Accept: "*/*" },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        url = await validarUrlPublica(new URL(res.headers.get("location")!, url).toString());
        continue;
      }
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }
      return { status: res.status, ok: res.ok, headers: res.headers, url: url.toString(), body: Buffer.concat(chunks) };
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error("Demasiadas redirecciones");
}

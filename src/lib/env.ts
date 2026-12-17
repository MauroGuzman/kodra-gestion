/**
 * Configuración de entorno centralizada. Falla temprano si faltan secretos en producción.
 */
function req(name: string, fallbackDev?: string): string {
  const v = process.env[name];
  if (v && v.length > 0) return v;
  if (process.env.NODE_ENV !== "production" && fallbackDev !== undefined) return fallbackDev;
  throw new Error(`Falta la variable de entorno ${name}`);
}

export const env = {
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get appHost() {
    return (process.env.APP_HOST ?? "localhost:3000").toLowerCase();
  },
  /** Host(s) del sitio público, separados por coma (ej: "kodra.com,www.kodra.com") */
  get publicHosts(): string[] {
    return (process.env.PUBLIC_SITE_HOST ?? "kodra.localhost:3000")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
  },
  get publicSiteUrl() {
    return (process.env.PUBLIC_SITE_URL ?? "http://kodra.localhost:3000").replace(/\/$/, "");
  },
  /** Clave maestra (32 bytes en base64 o hex) para cifrar secretos de proyecto y TOTP */
  get encryptionKey() {
    return req("APP_ENCRYPTION_KEY", "ZGV2LWtvZHJhLWVuY3J5cHRpb24ta2V5LTMyLWJ5dGU=");
  },
  get sessionDays() {
    return Number(process.env.SESSION_DAYS ?? 14);
  },
  get timezone() {
    return process.env.TZ_ESTUDIO ?? "America/Argentina/Tucuman";
  },
  get smtp() {
    return {
      host: process.env.SMTP_HOST ?? "",
      port: Number(process.env.SMTP_PORT ?? 587),
      user: process.env.SMTP_USER ?? "",
      pass: process.env.SMTP_PASS ?? "",
      from: process.env.SMTP_FROM ?? "Kodra <no-reply@kodra.local>",
      secure: process.env.SMTP_SECURE === "true",
    };
  },
  get cotizacionUrl() {
    return process.env.COTIZACION_URL ?? "https://dolarapi.com/v1/dolares";
  },
  get secureCookies() {
    return process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production";
  },
};

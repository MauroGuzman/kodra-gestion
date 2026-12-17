/**
 * Rate limit de ventana fija respaldado en Postgres (funciona con varias réplicas).
 * Un único UPSERT atómico por solicitud.
 */
import { prisma } from "./db";

export async function consumirRateLimit(clave: string, limite: number, ventanaSeg: number): Promise<{ ok: boolean; restantes: number; reintentarEn: number }> {
  const ahora = Date.now();
  const inicioVentana = new Date(Math.floor(ahora / (ventanaSeg * 1000)) * ventanaSeg * 1000);
  const rows = await prisma.$queryRaw<{ contador: number; ventanaInicio: Date }[]>`
    INSERT INTO "RateLimitBucket" ("clave", "ventanaInicio", "contador")
    VALUES (${clave}, ${inicioVentana}, 1)
    ON CONFLICT ("clave") DO UPDATE SET
      "contador" = CASE WHEN "RateLimitBucket"."ventanaInicio" = ${inicioVentana} THEN "RateLimitBucket"."contador" + 1 ELSE 1 END,
      "ventanaInicio" = ${inicioVentana}
    RETURNING "contador", "ventanaInicio"`;
  const contador = Number(rows[0]?.contador ?? 1);
  const reintentarEn = Math.ceil((inicioVentana.getTime() + ventanaSeg * 1000 - ahora) / 1000);
  return { ok: contador <= limite, restantes: Math.max(0, limite - contador), reintentarEn };
}

export async function limpiarRateLimits() {
  await prisma.rateLimitBucket.deleteMany({ where: { ventanaInicio: { lt: new Date(Date.now() - 24 * 3600 * 1000) } } });
}

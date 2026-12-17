/**
 * Autenticación con protección contra fuerza bruta (RF-SEG-01):
 *  - límite por IP (rate limit) y por cuenta (bloqueo temporal tras N fallos);
 *  - mensajes genéricos para no revelar si el email existe;
 *  - cada intento queda en LoginAttempt.
 */
import bcrypt from "bcryptjs";
import type { Superficie } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { consumirRateLimit } from "@/lib/rateLimit";
import { ErrorNegocio } from "@/lib/acciones";
import { verificarTotp } from "@/lib/totp";
import { descifrar } from "@/lib/cripto";

// Hash señuelo: igualar el tiempo de respuesta cuando el email no existe.
let hashFalso: string | null = null;
function HASH_FALSO_GET() {
  if (!hashFalso) hashFalso = bcrypt.hashSync("kodra-señuelo", 12);
  return hashFalso;
}

export function validarPolitica(pass: string): string | null {
  if (pass.length < 10) return "La contraseña debe tener al menos 10 caracteres.";
  if (!/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(pass) || !/\d/.test(pass)) return "La contraseña debe combinar letras y números.";
  if (pass.length > 200) return "La contraseña es demasiado larga.";
  return null;
}

export async function hashPassword(pass: string) {
  return bcrypt.hash(pass, 12);
}

export async function autenticar(emailRaw: string, password: string, superficie: Superficie, ip: string) {
  const email = emailRaw.trim().toLowerCase();
  const cfg = await getConfig("seguridad");

  const rlIp = await consumirRateLimit(`login:ip:${ip}`, cfg.maxIntentos * 4, cfg.ventanaMinutos * 60);
  if (!rlIp.ok) {
    await prisma.loginAttempt.create({ data: { email, ip, exito: false, motivo: "rate_limit_ip" } });
    throw new ErrorNegocio(`Demasiados intentos desde esta conexión. Probá de nuevo en ${Math.ceil(rlIp.reintentarEn / 60)} min.`);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const rolOk = user && (superficie === "PANEL" ? user.rol !== "CLIENTE" : user.rol === "CLIENTE");

  if (user?.bloqueadoHasta && user.bloqueadoHasta > new Date()) {
    await prisma.loginAttempt.create({ data: { email, ip, exito: false, motivo: "bloqueado" } });
    const min = Math.ceil((user.bloqueadoHasta.getTime() - Date.now()) / 60000);
    throw new ErrorNegocio(`La cuenta está bloqueada temporalmente por intentos fallidos. Reintentá en ${min} min.`);
  }

  const passOk = await bcrypt.compare(password, user?.passwordHash ?? HASH_FALSO_GET());
  if (!user || !rolOk || !user.activo || !user.passwordHash || !passOk) {
    await prisma.loginAttempt.create({ data: { email, ip, exito: false, motivo: !user ? "no_existe" : !passOk ? "password" : "inactivo_o_rol" } });
    if (user && !passOk) {
      const fallos = user.intentosFallidos + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          intentosFallidos: fallos >= cfg.maxIntentos ? 0 : fallos,
          bloqueadoHasta: fallos >= cfg.maxIntentos ? new Date(Date.now() + cfg.bloqueoMinutos * 60_000) : undefined,
        },
      });
      if (fallos >= cfg.maxIntentos)
        throw new ErrorNegocio(`Superaste el límite de ${cfg.maxIntentos} intentos. La cuenta quedó bloqueada ${cfg.bloqueoMinutos} minutos.`);
    }
    throw new ErrorNegocio("Email o contraseña incorrectos.");
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoAcceso: new Date() } }),
    prisma.loginAttempt.create({ data: { email, ip, exito: true } }),
  ]);
  return user;
}

export async function verificarSegundoFactor(userId: string, codigo: string, ip: string) {
  const rl = await consumirRateLimit(`2fa:${userId}`, 6, 300);
  if (!rl.ok) throw new ErrorNegocio("Demasiados intentos de código. Esperá unos minutos.");
  const u = await prisma.user.findUnique({ where: { id: userId } });
  if (!u?.totpHabilitado || !u.totpSecretEnc) throw new ErrorNegocio("El usuario no tiene 2FA habilitado.");
  const ok = verificarTotp(descifrar(u.totpSecretEnc), codigo);
  await prisma.loginAttempt.create({ data: { email: u.email, ip, exito: ok, motivo: ok ? "2fa_ok" : "2fa_fallido" } });
  if (!ok) throw new ErrorNegocio("Código incorrecto o vencido.");
}

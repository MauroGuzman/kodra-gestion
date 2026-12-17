/** Autogestión de cuenta: cambio seguro de contraseña y 2FA TOTP (RF-SEG-02, RF-POR-05). */
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { ErrorNegocio } from "@/lib/acciones";
import { cifrar, descifrar } from "@/lib/cripto";
import { generarSecretoTotp, otpauthUrl, verificarTotp } from "@/lib/totp";
import { auditar, type Actor } from "@/lib/auditoria";
import { hashPassword, validarPolitica } from "@/modules/auth/servicio";
import { invalidarSesionesDe } from "@/lib/auth/sesion";
import { consumirRateLimit } from "@/lib/rateLimit";

export async function cambiarPassword(userId: string, sesionId: string, actual: string, nueva: string, repetir: string, actor: Actor) {
  const rl = await consumirRateLimit(`cambiopass:${userId}`, 5, 900);
  if (!rl.ok) throw new ErrorNegocio("Demasiados intentos. Esperá unos minutos.");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!u.passwordHash || !(await bcrypt.compare(actual, u.passwordHash))) throw new ErrorNegocio("La contraseña actual no es correcta.", { actual: "Incorrecta" });
  const pol = validarPolitica(nueva);
  if (pol) throw new ErrorNegocio(pol, { nueva: pol });
  if (nueva !== repetir) throw new ErrorNegocio("Las contraseñas no coinciden.", { repetir: "No coincide" });
  if (await bcrypt.compare(nueva, u.passwordHash)) throw new ErrorNegocio("La nueva contraseña debe ser distinta de la actual.", { nueva: "Debe ser distinta" });
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(nueva), passwordCambiadaAt: new Date() } });
  await invalidarSesionesDe(userId, sesionId);
  await auditar(actor, "password.cambio", "User", userId);
}

export async function iniciar2fa(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.totpHabilitado) throw new ErrorNegocio("El 2FA ya está activo.");
  const secreto = generarSecretoTotp();
  await prisma.user.update({ where: { id: userId }, data: { totpSecretEnc: cifrar(secreto) } });
  return { secreto, url: otpauthUrl(secreto, u.email) };
}

export async function confirmar2fa(userId: string, codigo: string, actor: Actor) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!u.totpSecretEnc) throw new ErrorNegocio("Primero generá el código QR.");
  if (!verificarTotp(descifrar(u.totpSecretEnc), codigo)) throw new ErrorNegocio("El código no es válido. Revisá la hora del teléfono e intentá de nuevo.", { codigo: "Código inválido" });
  await prisma.user.update({ where: { id: userId }, data: { totpHabilitado: true } });
  await auditar(actor, "2fa.activar", "User", userId);
}

export async function desactivar2fa(userId: string, codigo: string, actor: Actor) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!u.totpHabilitado || !u.totpSecretEnc) throw new ErrorNegocio("El 2FA no está activo.");
  if (!verificarTotp(descifrar(u.totpSecretEnc), codigo)) throw new ErrorNegocio("Código inválido.", { codigo: "Código inválido" });
  await prisma.user.update({ where: { id: userId }, data: { totpHabilitado: false, totpSecretEnc: null } });
  await auditar(actor, "2fa.desactivar", "User", userId);
}

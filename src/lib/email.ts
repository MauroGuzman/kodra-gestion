/**
 * Envío de correo (SMTP vía nodemailer) con registro en EmailLog.
 * Si no hay SMTP configurado, el envío queda registrado como fallido sin romper el flujo.
 */
import nodemailer from "nodemailer";
import { env } from "./env";
import { prisma } from "./db";

let transport: nodemailer.Transporter | null = null;
function tx() {
  if (!env.smtp.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transport;
}

export function plantillaHtml(titulo: string, cuerpo: string): string {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#08090A;font-family:Inter,Segoe UI,Arial,sans-serif;color:#F8FAFC">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#08090A;padding:24px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#14171A;border:1px solid #262B32;border-radius:14px">
<tr><td style="padding:20px 24px;border-bottom:1px solid #262B32;font-weight:700;font-size:16px">kodra<span style="color:#1CE09A">.</span></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 16px;font-size:18px;color:#F8FAFC">${titulo}</h1><div style="font-size:14px;line-height:1.6;color:#CBD5E1">${cuerpo}</div></td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #262B32;font-size:11px;color:#64748B">Kodra · Estudio de desarrollo de software</td></tr>
</table></td></tr></table></body></html>`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function enviarEmail(para: string | string[], asunto: string, html: string, tipo: string): Promise<boolean> {
  const destinos = (Array.isArray(para) ? para : [para]).filter(Boolean);
  if (destinos.length === 0) return false;
  const t = tx();
  if (!t) {
    await prisma.emailLog.create({ data: { para: destinos.join(", "), asunto, tipo, ok: false, error: "SMTP no configurado" } });
    return false;
  }
  try {
    await t.sendMail({ from: env.smtp.from, to: destinos.join(", "), subject: asunto, html });
    await prisma.emailLog.create({ data: { para: destinos.join(", "), asunto, tipo, ok: true } });
    return true;
  } catch (e) {
    await prisma.emailLog.create({ data: { para: destinos.join(", "), asunto, tipo, ok: false, error: String((e as Error).message).slice(0, 500) } });
    return false;
  }
}

/** Emails de los socios activos (notificaciones a "los tres socios"). */
export async function emailsSocios(): Promise<string[]> {
  const u = await prisma.user.findMany({ where: { rol: "SOCIO", activo: true }, select: { email: true } });
  return u.map((x) => x.email);
}

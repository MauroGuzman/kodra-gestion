"use server";
import QRCode from "qrcode";
import { ctxPanel, ejecutar, type EstadoAccion } from "@/lib/acciones";
import { cambiarPassword, confirmar2fa, desactivar2fa, iniciar2fa } from "@/modules/cuenta/servicio";

export async function accionCambiarPassword(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    await cambiarPassword(c.s.usuario.id, c.s.sesionId, String(fd.get("actual") ?? ""), String(fd.get("nueva") ?? ""), String(fd.get("repetir") ?? ""), c.actor);
    return { mensaje: "Contraseña actualizada. Se cerraron tus otras sesiones." };
  });
}

export async function accionIniciar2fa(_: EstadoAccion): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    const r = await iniciar2fa(c.s.usuario.id);
    const qr = await QRCode.toDataURL(r.url, { margin: 1, width: 220, color: { dark: "#08090A", light: "#F8FAFC" } });
    return { datos: { qr, secreto: r.secreto } };
  });
}

export async function accionConfirmar2fa(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    await confirmar2fa(c.s.usuario.id, String(fd.get("codigo") ?? ""), c.actor);
    return { mensaje: "Verificación en dos pasos activada." };
  });
}

export async function accionDesactivar2fa(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxPanel();
    await desactivar2fa(c.s.usuario.id, String(fd.get("codigo") ?? ""), c.actor);
    return { mensaje: "Verificación en dos pasos desactivada." };
  });
}

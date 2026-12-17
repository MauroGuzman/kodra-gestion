"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zBool, zEmail, zTexto, type EstadoAccion } from "@/lib/acciones";
import { cambiarActivoPortal, crearAccesoPortal, eliminarAccesoPortal, restablecerAcceso } from "@/modules/portal/usuarios";

export async function crearAcceso(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ clienteId: z.string(), nombre: zTexto(120), email: zEmail, esAdminCliente: zBool }).parse(obj(fd));
    const r = await crearAccesoPortal(d.clienteId, { nombre: d.nombre, email: d.email, esAdminCliente: d.esAdminCliente }, c.actor);
    revalidatePath(`/clientes/${d.clienteId}`);
    return {
      mensaje: r.enviado ? "Acceso creado y enlace de activación enviado por email." : "Acceso creado. No se pudo enviar el email: compartí el enlace manualmente.",
      datos: { enlace: r.enlace, mantenerAbierto: true },
    };
  });
}

export async function accionAcceso(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const userId = String(fd.get("userId"));
    const op = String(fd.get("op"));
    if (op === "desactivar") await cambiarActivoPortal(userId, false, c.actor);
    else if (op === "reactivar") await cambiarActivoPortal(userId, true, c.actor);
    else if (op === "eliminar") await eliminarAccesoPortal(userId, c.actor);
    else if (op === "restablecer") {
      const r = await restablecerAcceso(userId, c.actor);
      return { mensaje: r.enviado ? "Enlace enviado por email." : "No se pudo enviar el email.", datos: { enlace: r.enlace } };
    }
    revalidatePath("/clientes");
  });
}

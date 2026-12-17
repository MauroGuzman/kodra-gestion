"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zTexto, type EstadoAccion } from "@/lib/acciones";
import { crearApiKey, revocarApiKey } from "@/modules/finanzas/apiKeys";

export async function nuevaApiKey(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ nombre: zTexto(80), permiso: z.enum(["LECTURA", "LECTURA_ESCRITURA"]) }).parse(obj(fd));
    const r = await crearApiKey(d.nombre, d.permiso, c.actor);
    revalidatePath("/configuracion/api");
    return { mensaje: "API Key creada. Copiala ahora: no se volverá a mostrar.", datos: { secreto: r.secreto, mantenerAbierto: true } };
  });
}

export async function revocarKey(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await revocarApiKey(String(fd.get("id")), c.actor);
    revalidatePath("/configuracion/api");
  });
}

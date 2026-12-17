"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zBool, zEmailOpc, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { actualizarCliente, crearCliente, eliminarCliente } from "@/modules/clientes/servicio";
import { assetDesdeArchivo } from "@/modules/assets/servicio";

const zCliente = z.object({
  nombre: zTexto(150),
  razonSocial: zTextoOpc(200),
  email: zEmailOpc,
  telefono: zTextoOpc(50),
  whatsapp: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.replace(/[^\d+]/g, "") : undefined), z.string().regex(/^\+?\d{8,15}$/, "WhatsApp inválido: usá formato internacional, ej. 5493815551234").optional()),
  cuit: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.replace(/[^\d]/g, "") : undefined), z.string().length(11, "El CUIT debe tener 11 dígitos").optional()),
  condicionIva: zTextoOpc(60),
  domicilioFiscal: zTextoOpc(250),
  notasInternas: zTextoOpc(5000),
  estado: z.enum(["POTENCIAL", "ACTIVO", "INACTIVO"]),
  publicable: zBool,
  destacado: zBool,
  descripcionPublica: zTextoOpc(1000),
});

export async function guardarCliente(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = zCliente.parse(obj(fd));
    const logo = await assetDesdeArchivo(fd.get("logo"), c.actor.id);
    const id = String(fd.get("id") ?? "");
    const quitarLogo = fd.get("quitarLogo") === "on";
    if (id) {
      await actualizarCliente(id, d, logo ? logo.id : quitarLogo ? null : undefined, c.actor);
      revalidatePath(`/clientes/${id}`);
      return { mensaje: "Cliente actualizado." };
    }
    const nuevo = await crearCliente(d, logo?.id ?? null, c.actor);
    revalidatePath("/clientes");
    return { mensaje: "Cliente creado.", datos: { id: nuevo.id } };
  });
}

export async function borrarCliente(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await eliminarCliente(String(fd.get("id")), c.actor);
    revalidatePath("/clientes");
  });
}

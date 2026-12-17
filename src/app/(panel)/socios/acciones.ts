"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zFecha, zImporte, zMoneda, zPeriodo, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { cerrarLiquidacion, eliminarMovSocio, reabrirLiquidacion, registrarMovSocio } from "@/modules/finanzas/liquidacion";

const opc = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

export async function accionMovSocio(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z
      .object({
        tipo: z.enum(["RETIRO", "TRANSFERENCIA"]),
        periodo: zPeriodo,
        fecha: zFecha,
        socioId: z.string().min(1, "Elegí el socio"),
        socioDestinoId: z.preprocess(opc, z.string().optional()),
        cuentaId: z.preprocess(opc, z.string().optional()),
        monto: zImporte(),
        moneda: zMoneda,
        notas: zTextoOpc(500),
      })
      .parse(obj(fd));
    await registrarMovSocio(d, c.actor);
    revalidatePath("/socios");
    return { mensaje: d.tipo === "RETIRO" ? "Retiro registrado." : "Transferencia registrada." };
  });
}

export async function accionEliminarMovSocio(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await eliminarMovSocio(String(fd.get("id")), c.actor);
    revalidatePath("/socios");
  });
}

export async function accionCerrar(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await cerrarLiquidacion(zPeriodo.parse(fd.get("periodo")), c.actor);
    revalidatePath("/socios");
  });
}

export async function accionReabrir(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await reabrirLiquidacion(zPeriodo.parse(fd.get("periodo")), c.actor);
    revalidatePath("/socios");
  });
}

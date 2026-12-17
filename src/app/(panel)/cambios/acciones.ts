"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zEntero, zImporte, zMoneda, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { crearPedido, marcarEntregado, presupuestar, responder } from "@/modules/cambios/servicio";

function refrescar() {
  revalidatePath("/cambios");
  revalidatePath("/");
}

export async function accionCrearPedido(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ proyectoId: z.string().min(1, "Elegí un proyecto"), titulo: zTexto(150), descripcion: zTexto(5000) }).parse(obj(fd));
    await crearPedido(d, "PANEL", c.actor);
    refrescar();
    return { mensaje: "Pedido registrado." };
  });
}

export async function accionPresupuestar(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), monto: zImporte(), moneda: zMoneda, plazoDias: zEntero(1, 365), vencimientoCobroDias: zEntero(0, 90) }).parse(obj(fd));
    await presupuestar(d.id, d, c.actor);
    refrescar();
    return { mensaje: "Presupuesto enviado. El cliente puede aprobarlo desde su portal." };
  });
}

export async function accionResponder(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), decision: z.enum(["aprobar", "rechazar"]), motivo: zTextoOpc(500) }).parse(obj(fd));
    await responder(d.id, d.decision === "aprobar", d.motivo, c.actor);
    refrescar();
    revalidatePath("/cobros");
  });
}

export async function accionEntregar(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await marcarEntregado(String(fd.get("id")), c.actor);
    refrescar();
  });
}

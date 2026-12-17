"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zEntero, zFecha, zImporte, zImporteOpc, zMoneda, zTexto, zTextoOpc, type EstadoAccion } from "@/lib/acciones";
import { cancelarRecurrencia, crearMovimiento, crearRecurrencia, editarMovimiento, eliminarMovimiento, realizarMovimiento } from "@/modules/finanzas/servicio";

const MEDIOS = ["TRANSFERENCIA", "EFECTIVO", "BILLETERA_VIRTUAL", "CRIPTO", "OTRO"] as const;
const opc = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

const zMov = z.object({
  tipo: z.enum(["ENTRADA", "SALIDA"]),
  estado: z.enum(["REALIZADO", "FUTURO"]),
  fecha: zFecha,
  monto: zImporte(),
  moneda: zMoneda,
  descripcion: zTexto(250),
  categoriaId: z.string().min(1, "Elegí una categoría"),
  centroCosto: zTextoOpc(80),
  proyectoId: z.preprocess(opc, z.string().optional()),
  cuentaId: z.string().min(1, "Elegí origen/pagador"),
  medio: z.preprocess(opc, z.enum(MEDIOS).optional()),
  notas: zTextoOpc(1000),
});

function refrescar() {
  revalidatePath("/finanzas");
  revalidatePath("/socios");
  revalidatePath("/");
}

export async function guardarMovimiento(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = zMov.parse(obj(fd));
    const id = String(fd.get("id") ?? "");
    if (id) await editarMovimiento(id, d, c.actor);
    else await crearMovimiento(d, c.actor);
    refrescar();
    return { mensaje: id ? "Movimiento actualizado." : "Movimiento registrado." };
  });
}

export async function borrarMovimiento(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    await eliminarMovimiento(String(fd.get("id")), c.actor);
    refrescar();
  });
}

export async function accionRealizar(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ id: z.string(), fecha: zFecha, monto: zImporteOpc }).parse(obj(fd));
    await realizarMovimiento(d.id, d.fecha, c.actor, d.monto);
    refrescar();
    return { mensaje: "Movimiento marcado como realizado." };
  });
}

export async function accionRecurrencia(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z
      .object({
        descripcion: zTexto(200),
        categoriaId: z.string().min(1, "Elegí una categoría"),
        monto: zImporte(),
        moneda: zMoneda,
        cuentaId: z.string().min(1, "Elegí el pagador"),
        proyectoId: z.preprocess(opc, z.string().optional()),
        medio: z.preprocess(opc, z.enum(MEDIOS).optional()),
        diaMes: zEntero(1, 31),
        desde: zFecha,
        meses: zEntero(1, 60),
      })
      .parse(obj(fd));
    await crearRecurrencia(d, c.actor);
    refrescar();
    return { mensaje: `Se programaron ${d.meses} período(s) futuros.` };
  });
}

export async function accionCancelarRecurrencia(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const n = await cancelarRecurrencia(String(fd.get("id")), c.actor);
    refrescar();
    return { mensaje: `Se eliminaron ${n} período(s) futuros.` };
  });
}

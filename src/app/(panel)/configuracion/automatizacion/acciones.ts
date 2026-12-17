"use server";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, ErrorNegocio, type EstadoAccion } from "@/lib/acciones";
import { auditar } from "@/lib/auditoria";
import { ejecutarJob, JOBS, tareaDiaria, tareaLimpieza, tareaMonitores, tareaSemanal, type NombreJob } from "@/modules/automatizacion/jobs";

export async function ejecutarAhora(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const nombre = String(fd.get("job")) as NombreJob;
    if (!(nombre in JOBS)) throw new ErrorNegocio("Proceso inexistente.");
    const fn = { diario: () => tareaDiaria(c.actor), monitores: () => tareaMonitores(), semanal: () => tareaSemanal(), limpieza: () => tareaLimpieza() }[nombre];
    const r = await ejecutarJob(nombre, fn as () => Promise<unknown>);
    await auditar(c.actor, "automatizacion.ejecutar", "JobRun", null, { nombre, omitido: r.omitido, error: r.error ?? null });
    revalidatePath("/configuracion/automatizacion");
    if (r.omitido) return { error: "El proceso ya se está ejecutando en este momento." };
    if (r.error) return { error: `Falló: ${r.error}` };
    return { mensaje: `${JOBS[nombre]}: ejecutado.` };
  });
}

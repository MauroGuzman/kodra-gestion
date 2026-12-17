"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zBool, zTexto, ErrorNegocio, type EstadoAccion } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { auditar } from "@/lib/auditoria";

const zPlantilla = z.object({
  nombre: zTexto(120),
  fase: z.enum(["INICIO", "ENTREGA"]),
  porDefecto: zBool,
  items: z.preprocess(
    (v) => (typeof v === "string" ? v.split("\n").map((l) => l.replace(/^\s*[-*•\d.)]+\s*/, "").trim()).filter(Boolean) : []),
    z.array(z.string().max(300, "Cada ítem admite hasta 300 caracteres")).min(1, "Agregá al menos un ítem (uno por línea)").max(100, "Máximo 100 ítems")
  ),
});

export async function guardarPlantilla(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = zPlantilla.parse(obj(fd));
    const id = String(fd.get("id") ?? "");
    await prisma.$transaction(async (tx) => {
      const data = { nombre: d.nombre, fase: d.fase, porDefecto: d.porDefecto };
      const p = id ? await tx.plantillaChecklist.update({ where: { id }, data }) : await tx.plantillaChecklist.create({ data });
      await tx.plantillaChecklistItem.deleteMany({ where: { plantillaId: p.id } });
      await tx.plantillaChecklistItem.createMany({ data: d.items.map((texto, i) => ({ plantillaId: p.id, texto, orden: i + 1 })) });
    });
    await auditar(c.actor, id ? "plantilla.editar" : "plantilla.crear", "PlantillaChecklist", id || null, { nombre: d.nombre, fase: d.fase, porDefecto: d.porDefecto, items: d.items.length });
    revalidatePath("/configuracion/plantillas");
    return { mensaje: "Plantilla guardada. Los checklists ya aplicados a proyectos no se modifican." };
  });
}

export async function borrarPlantilla(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const p = await prisma.plantillaChecklist.findUnique({ where: { id: String(fd.get("id")) } });
    if (!p) throw new ErrorNegocio("La plantilla ya no existe.");
    await prisma.plantillaChecklist.delete({ where: { id: p.id } });
    await auditar(c.actor, "plantilla.eliminar", "PlantillaChecklist", p.id, { nombre: p.nombre });
    revalidatePath("/configuracion/plantillas");
  });
}

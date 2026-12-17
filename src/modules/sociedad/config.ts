/** Esquema de participación societaria (RF-SOC-01): por defecto 33,33 % c/u; debe sumar 100 %. */
import { prisma } from "@/lib/db";
import { D } from "@/lib/dinero";
import { ErrorNegocio } from "@/lib/acciones";
import { auditar, type Actor } from "@/lib/auditoria";

export async function actualizarSocios(datos: Array<{ id: string; nombre: string; porcentaje: string; color: string }>, actor: Actor) {
  const total = datos.reduce((a, d) => a.add(new D(d.porcentaje)), new D(0));
  if (!total.eq(100)) throw new ErrorNegocio(`Los porcentajes deben sumar exactamente 100 % (suman ${total.toFixed(4)} %).`);
  if (datos.some((d) => new D(d.porcentaje).isNeg())) throw new ErrorNegocio("Ningún porcentaje puede ser negativo.");
  const antes = await prisma.socio.findMany({ orderBy: { numero: "asc" } });
  await prisma.$transaction(async (tx) => {
    for (const d of datos) {
      await tx.socio.update({ where: { id: d.id }, data: { nombre: d.nombre, porcentaje: d.porcentaje, color: d.color } });
      await tx.cuenta.updateMany({ where: { socioId: d.id, tipo: "SOCIO" }, data: { nombre: `Bolsillo · ${d.nombre}` } });
    }
  });
  await auditar(actor, "sociedad.participacion", "Socio", null, {
    antes: antes.map((s) => ({ numero: s.numero, nombre: s.nombre, porcentaje: s.porcentaje.toString() })),
    despues: datos,
  });
}

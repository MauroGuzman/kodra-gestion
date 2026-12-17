import { prisma } from "@/lib/db";

export async function opcionesFinanzas() {
  const [categorias, cuentas, proyectos, socios] = await Promise.all([
    prisma.categoriaFinanciera.findMany({ where: { activa: true }, orderBy: { nombre: "asc" } }),
    prisma.cuenta.findMany({ where: { activa: true }, orderBy: [{ tipo: "asc" }, { nombre: "asc" }] }),
    prisma.proyecto.findMany({ orderBy: { nombre: "asc" }, select: { id: true, nombre: true } }),
    prisma.socio.findMany({ orderBy: { numero: "asc" } }),
  ]);
  return {
    categorias: categorias.map((c) => ({ valor: c.id, texto: c.nombre })),
    cuentas: cuentas.map((c) => ({ valor: c.id, texto: c.tipo === "CAJA_COMUN" ? c.nombre : c.nombre.replace("Bolsillo · ", "Socio: ") })),
    proyectos: proyectos.map((p) => ({ valor: p.id, texto: p.nombre })),
    socios: socios.map((s) => ({ valor: s.id, texto: s.nombre })),
  };
}

import { prisma } from "@/lib/db";

/** Listas para selects de formularios de proyecto. */
export async function opcionesProyecto() {
  const [clientes, usuarios] = await Promise.all([
    prisma.cliente.findMany({ orderBy: { nombre: "asc" }, select: { id: true, nombre: true } }),
    prisma.user.findMany({ where: { rol: { in: ["SOCIO", "COLABORADOR"] }, activo: true }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, rol: true } }),
  ]);
  return {
    clientes: clientes.map((c) => ({ valor: c.id, texto: c.nombre })),
    socios: usuarios.filter((u) => u.rol === "SOCIO").map((u) => ({ valor: u.id, texto: u.nombre })),
    colaboradores: usuarios.filter((u) => u.rol === "COLABORADOR").map((u) => ({ valor: u.id, texto: u.nombre })),
  };
}

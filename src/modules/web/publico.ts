/**
 * Datos del sitio público (RF-WEB-02/03). Selección explícita de campos: nunca
 * montos, credenciales, notas internas ni propuestas en curso.
 */
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getConfig } from "@/lib/config";
import { TIPO_PROYECTO } from "@/lib/etiquetas";

/** Prefijo de enlaces: "" en el dominio público, "/sitio" en la vista previa del panel. */
export async function basePublica(): Promise<string> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").toLowerCase();
  return env.publicHosts.includes(host) ? "" : "/sitio";
}

export async function datosSitio() {
  const [web, proyectos, clientes, equipo, servicios] = await Promise.all([
    getConfig("web"),
    prisma.proyecto.findMany({
      where: { publicable: true, estado: { not: "PROPUESTA" } },
      select: { id: true, nombre: true, tipo: true, stack: true, descripcionPublica: true, urlPublica: true, destacado: true, color: true, logoId: true, cliente: { select: { nombre: true, publicable: true } } },
      orderBy: [{ destacado: "desc" }, { fechaEntrega: "desc" }, { nombre: "asc" }],
    }),
    prisma.cliente.findMany({ where: { publicable: true }, select: { id: true, nombre: true, descripcionPublica: true, logoId: true, destacado: true }, orderBy: [{ destacado: "desc" }, { nombre: "asc" }] }),
    prisma.miembroEquipo.findMany({ where: { publicado: true }, select: { id: true, nombre: true, rol: true, bio: true, fotoId: true }, orderBy: [{ orden: "asc" }, { nombre: "asc" }] }),
    prisma.servicioWeb.findMany({ where: { publicado: true }, select: { id: true, titulo: true, descripcion: true, icono: true }, orderBy: { orden: "asc" } }),
  ]);
  return {
    web,
    proyectos: proyectos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      tipo: TIPO_PROYECTO[p.tipo],
      stack: p.stack,
      descripcion: p.descripcionPublica,
      url: p.urlPublica,
      destacado: p.destacado,
      color: p.color,
      logoId: p.logoId,
      // El nombre del cliente sólo si el cliente también está publicado.
      cliente: p.cliente.publicable ? p.cliente.nombre : null,
    })),
    clientes,
    equipo,
    servicios,
  };
}

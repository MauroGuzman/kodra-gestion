"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ctxSocio, ejecutar, obj, zBool, zEmailOpc, zEntero, zTexto, zTextoOpc, zUrlOpc, ErrorNegocio, type EstadoAccion } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { auditar } from "@/lib/auditoria";
import { setConfig } from "@/lib/config";
import { assetDesdeArchivo } from "@/modules/assets/servicio";
import { crearCliente } from "@/modules/clientes/servicio";

function revalidarSitio() {
  revalidatePath("/sitio", "layout");
  revalidatePath("/web", "layout");
}

// ---- Textos y canales (RF-WEB-04) -----------------------------------------------
export async function guardarTextosWeb(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z
      .object({
        titulo: zTexto(60),
        eslogan: zTexto(140),
        subtitulo: zTexto(400),
        quienesSomos: zTexto(4000),
        email: zEmailOpc,
        telefono: zTextoOpc(40),
        whatsapp: zTextoOpc(40),
        ubicacion: zTextoOpc(120),
        instagram: zUrlOpc,
        linkedin: zUrlOpc,
        github: zUrlOpc,
        x: zUrlOpc,
      })
      .parse(obj(fd));
    const limpio = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v ?? ""])) as Record<string, string>;
    await setConfig("web", limpio, c.actor.id);
    await auditar(c.actor, "web.textos", "Configuracion", "web", limpio);
    revalidarSitio();
    return { mensaje: "Textos del sitio actualizados." };
  });
}

// ---- Equipo -----------------------------------------------------------------------
export async function guardarMiembro(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ nombre: zTexto(120), rol: zTexto(120), bio: zTextoOpc(800), orden: zEntero(0, 999), publicado: zBool }).parse(obj(fd));
    const foto = await assetDesdeArchivo(fd.get("foto"), c.actor.id);
    const id = String(fd.get("id") ?? "");
    const data = { ...d, bio: d.bio ?? null, ...(foto ? { fotoId: foto.id } : fd.get("quitarFoto") === "on" ? { fotoId: null } : {}) };
    const m = id ? await prisma.miembroEquipo.update({ where: { id }, data }) : await prisma.miembroEquipo.create({ data });
    await auditar(c.actor, id ? "web.equipo.editar" : "web.equipo.crear", "MiembroEquipo", m.id, { nombre: d.nombre, publicado: d.publicado });
    revalidarSitio();
  });
}

export async function borrarMiembro(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const m = await prisma.miembroEquipo.delete({ where: { id: String(fd.get("id")) } });
    await auditar(c.actor, "web.equipo.eliminar", "MiembroEquipo", m.id, { nombre: m.nombre });
    revalidarSitio();
  });
}

// ---- Servicios -------------------------------------------------------------------
export async function guardarServicio(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const d = z.object({ titulo: zTexto(80), descripcion: zTexto(500), icono: z.enum(["globe", "cart", "phone", "code", "spark", "shield"]), orden: zEntero(0, 999), publicado: zBool }).parse(obj(fd));
    const id = String(fd.get("id") ?? "");
    const s = id ? await prisma.servicioWeb.update({ where: { id }, data: d }) : await prisma.servicioWeb.create({ data: d });
    await auditar(c.actor, id ? "web.servicio.editar" : "web.servicio.crear", "ServicioWeb", s.id, d);
    revalidarSitio();
  });
}

export async function borrarServicio(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const s = await prisma.servicioWeb.delete({ where: { id: String(fd.get("id")) } });
    await auditar(c.actor, "web.servicio.eliminar", "ServicioWeb", s.id, { titulo: s.titulo });
    revalidarSitio();
  });
}

// ---- Publicación de proyectos y clientes (RF-WEB-03) ---------------------------------
const zPublicacion = z.object({ publicable: zBool, destacado: zBool, descripcionPublica: zTextoOpc(1500) });

export async function publicarProyecto(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const d = zPublicacion.extend({ urlPublica: zUrlOpc }).parse(obj(fd));
    const p = await prisma.proyecto.findUniqueOrThrow({ where: { id } });
    if (d.publicable && p.estado === "PROPUESTA") throw new ErrorNegocio("Las propuestas en curso no se pueden publicar.");
    if (d.publicable && !d.descripcionPublica) throw new ErrorNegocio("Escribí una descripción comercial antes de publicarlo.", { descripcionPublica: "Obligatoria para publicar" });
    await prisma.proyecto.update({ where: { id }, data: { ...d, descripcionPublica: d.descripcionPublica ?? null, urlPublica: d.urlPublica ?? null } });
    await auditar(c.actor, "web.proyecto.publicacion", "Proyecto", id, d, { proyectoId: id });
    revalidarSitio();
  });
}

export async function publicarCliente(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const d = zPublicacion.parse(obj(fd));
    await prisma.cliente.update({ where: { id }, data: { ...d, descripcionPublica: d.descripcionPublica ?? null } });
    await auditar(c.actor, "web.cliente.publicacion", "Cliente", id, d);
    revalidarSitio();
  });
}

// ---- Leads (RF-WEB-06) ---------------------------------------------------------------
export async function actualizarLead(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const id = String(fd.get("id"));
    const d = z
      .object({
        estado: z.enum(["NUEVA", "CONTACTADA", "GANADA", "ARCHIVADA"]).optional(),
        socioAsignadoId: z.preprocess((v) => (v === "" ? null : v), z.string().nullable().optional()),
        notas: zTextoOpc(4000),
      })
      .parse(obj(fd));
    if (d.socioAsignadoId && !(await prisma.user.count({ where: { id: d.socioAsignadoId, rol: "SOCIO", activo: true } }))) throw new ErrorNegocio("Socio inválido.");
    const data = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
    if ("notas" in Object.fromEntries(fd) && d.notas === undefined) Object.assign(data, { notas: null });
    await prisma.lead.update({ where: { id }, data });
    await auditar(c.actor, "lead.actualizar", "Lead", id, data);
    revalidatePath("/web/leads");
  });
}

/** Conversión en un clic a cliente potencial. */
export async function convertirLead(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const l = await prisma.lead.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
    if (l.clienteId) throw new ErrorNegocio("Este lead ya fue convertido en cliente.");
    const cliente = await crearCliente(
      {
        nombre: l.empresa || l.nombre,
        email: l.email,
        telefono: l.telefono ?? undefined,
        notasInternas: `Contacto: ${l.nombre}\nConsulta web del ${l.createdAt.toLocaleDateString("es-AR")}:\n${l.mensaje}`,
        estado: "POTENCIAL",
        publicable: false,
        destacado: false,
      },
      null,
      c.actor
    );
    await prisma.lead.update({ where: { id: l.id }, data: { clienteId: cliente.id, estado: l.estado === "NUEVA" ? "CONTACTADA" : l.estado, socioAsignadoId: l.socioAsignadoId ?? c.actor.id } });
    await auditar(c.actor, "lead.convertir", "Lead", l.id, { clienteId: cliente.id });
    revalidatePath("/web/leads");
    return { mensaje: "Cliente potencial creado.", datos: { clienteId: cliente.id } };
  });
}

export async function eliminarLead(_: EstadoAccion, fd: FormData): Promise<EstadoAccion> {
  return ejecutar(async () => {
    const c = await ctxSocio();
    const l = await prisma.lead.delete({ where: { id: String(fd.get("id")) } });
    await auditar(c.actor, "lead.eliminar", "Lead", l.id, { email: l.email });
    revalidatePath("/web/leads");
  });
}

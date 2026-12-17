import { NextResponse } from "next/server";
import { leerSesion } from "@/lib/auth/sesion";
import { filtroProyectosVisibles } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { aISO, formatFecha } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { ESTADO_COBRO, ESTADO_PROYECTO, TIPO_ENLACE } from "@/lib/etiquetas";

/** RF-BUS-01: búsqueda global respetando el RBAC (colaboradores: sólo sus proyectos). */
export async function GET(req: Request) {
  const s = await leerSesion("PANEL");
  if (!s || s.pendiente2fa || (s.usuario.rol !== "SOCIO" && s.usuario.rol !== "COLABORADOR")) return NextResponse.json({ resultados: [] }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ resultados: [] });
  const socio = s.usuario.rol === "SOCIO";
  const ci = { contains: q, mode: "insensitive" as const };
  const visibles = filtroProyectosVisibles(s);

  const [clientes, proyectos, enlaces, cobros, gastos] = await Promise.all([
    socio ? prisma.cliente.findMany({ where: { OR: [{ nombre: ci }, { razonSocial: ci }, { email: ci }, { cuit: ci }] }, select: { id: true, nombre: true, estado: true }, take: 6 }) : [],
    prisma.proyecto.findMany({ where: { ...visibles, OR: [{ nombre: ci }, { cliente: { nombre: ci } }] }, select: { id: true, nombre: true, estado: true, cliente: { select: { nombre: true } } }, take: 8 }),
    prisma.enlace.findMany({ where: { proyecto: visibles, OR: [{ titulo: ci }, { url: ci }] }, select: { titulo: true, url: true, tipo: true, proyecto: { select: { nombre: true } } }, take: 6 }),
    socio
      ? prisma.cobro.findMany({
          where: { OR: [{ descripcion: ci }, { proyecto: { nombre: ci } }, { proyecto: { cliente: { nombre: ci } } }] },
          select: { id: true, descripcion: true, monto: true, moneda: true, estado: true, fechaVencimiento: true, proyectoId: true, proyecto: { select: { nombre: true } } },
          orderBy: { fechaVencimiento: "desc" },
          take: 6,
        })
      : [],
    socio
      ? prisma.movimientoFinanciero.findMany({
          where: { OR: [{ descripcion: ci }, { notas: ci }, { categoria: { nombre: ci } }] },
          select: { id: true, descripcion: true, monto: true, moneda: true, fecha: true, tipo: true, categoria: { select: { nombre: true } } },
          orderBy: { fecha: "desc" },
          take: 6,
        })
      : [],
  ]);

  const resultados = [
    ...proyectos.map((p) => ({ tipo: "Proyecto", titulo: p.nombre, detalle: `${p.cliente.nombre} · ${ESTADO_PROYECTO[p.estado]}`, href: `/proyectos/${p.id}` })),
    ...clientes.map((c) => ({ tipo: "Cliente", titulo: c.nombre, detalle: c.estado.toLowerCase(), href: `/clientes/${c.id}` })),
    ...enlaces.map((e) => ({ tipo: "Enlace", titulo: e.titulo, detalle: `${e.proyecto.nombre} · ${TIPO_ENLACE[e.tipo]}`, href: e.url })),
    ...cobros.map((c) => ({
      tipo: "Cobro",
      titulo: c.descripcion,
      detalle: `${c.proyecto.nombre} · ${formatMonto(c.monto, c.moneda)} · vence ${formatFecha(c.fechaVencimiento)} · ${ESTADO_COBRO[c.estado]}`,
      href: `/cobros?mes=${aISO(c.fechaVencimiento)!.slice(0, 7)}&proyecto=${c.proyectoId}`,
    })),
    ...gastos.map((g) => ({
      tipo: g.tipo === "SALIDA" ? "Gasto" : "Ingreso",
      titulo: g.descripcion,
      detalle: `${g.categoria.nombre} · ${formatMonto(g.monto, g.moneda)} · ${formatFecha(g.fecha)}`,
      href: `/finanzas?mes=${aISO(g.fecha)!.slice(0, 7)}`,
    })),
  ];
  return NextResponse.json({ resultados }, { headers: { "Cache-Control": "no-store" } });
}

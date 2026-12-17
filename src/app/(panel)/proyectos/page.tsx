import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requierePanel } from "@/lib/auth/sesion";
import { filtroProyectosVisibles } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { Encabezado, Vacio } from "@/components/ui/Basicos";
import { ESTADO_PROYECTO, TIPO_PROYECTO } from "@/lib/etiquetas";
import { aISO, formatFecha, hoy } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { calcularSalud } from "@/modules/proyectos/salud";
import { KanbanProyectos, type Columna, type Tarjeta } from "./Kanban";

export const metadata: Metadata = { title: "Proyectos" };

export default async function ProyectosPage({ searchParams }: { searchParams: Promise<{ q?: string; cerrados?: string; salud?: string }> }) {
  const s = await requierePanel();
  const socio = s.usuario.rol === "SOCIO";
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const verCerrados = sp.cerrados === "1";
  const where: Prisma.ProyectoWhereInput = {
    ...filtroProyectosVisibles(s),
    ...(verCerrados ? {} : { estado: { not: "CERRADO" } }),
    ...(q ? { OR: [{ nombre: { contains: q, mode: "insensitive" } }, { cliente: { nombre: { contains: q, mode: "insensitive" } } }, { stack: { has: q } }] } : {}),
  };
  const proyectos = await prisma.proyecto.findMany({
    where,
    orderBy: [{ ordenKanban: "asc" }, { createdAt: "asc" }],
    include: {
      cliente: { select: { nombre: true } },
      socioReferente: { select: { nombre: true } },
      suscripciones: { where: { activa: true }, include: { plan: { select: { nombre: true } } }, take: 1 },
      checklists: { select: { items: { select: { completado: true } } } },
      cobros: socio ? { where: { estado: { in: ["PENDIENTE", "PARCIAL"] } }, orderBy: { fechaVencimiento: "asc" }, take: 1, select: { monto: true, montoPagado: true, moneda: true, fechaVencimiento: true } } : false,
    },
  });
  const salud = await calcularSalud(proyectos.map((p) => p.id));
  const h = hoy();

  let tarjetas: Tarjeta[] = proyectos.map((p) => {
    const items = p.checklists.flatMap((c) => c.items);
    const sub = p.suscripciones[0];
    const cobro = "cobros" in p && Array.isArray(p.cobros) ? p.cobros[0] : undefined;
    const entrega = aISO(p.fechaEntrega);
    const mostrarEntrega = entrega && (p.estado === "PROPUESTA" || p.estado === "EN_DESARROLLO");
    return {
      id: p.id,
      nombre: p.nombre,
      color: p.color,
      logoId: p.logoId,
      cliente: p.cliente.nombre,
      tipo: TIPO_PROYECTO[p.tipo],
      salud: salud.get(p.id)!,
      checklist: { hechos: items.filter((i) => i.completado).length, total: items.length },
      referente: p.socioReferente?.nombre ?? null,
      plan: sub ? (socio ? `${sub.plan.nombre} · ${formatMonto(sub.tarifa, sub.moneda)}` : sub.plan.nombre) : null,
      entrega: mostrarEntrega ? formatFecha(entrega) : null,
      entregaVencida: !!(mostrarEntrega && entrega! < h),
      proximoCobro: cobro ? { texto: `${formatMonto(cobro.monto.sub(cobro.montoPagado), cobro.moneda)} · ${formatFecha(cobro.fechaVencimiento)}`, vencido: aISO(cobro.fechaVencimiento)! < h } : null,
    };
  });
  if (sp.salud === "rojo" || sp.salud === "amarillo") tarjetas = tarjetas.filter((t) => t.salud.color === sp.salud || (sp.salud === "amarillo" && t.salud.color === "rojo"));
  const ids = new Set(tarjetas.map((t) => t.id));

  const columnas: Columna[] = (Object.keys(ESTADO_PROYECTO) as Array<keyof typeof ESTADO_PROYECTO>).filter((e) => verCerrados || e !== "CERRADO").map((e) => ({ estado: e, titulo: ESTADO_PROYECTO[e] }));
  const inicial: Record<string, string[]> = Object.fromEntries(columnas.map((c) => [c.estado, proyectos.filter((p) => p.estado === c.estado && ids.has(p.id)).map((p) => p.id)]));
  const conAlerta = tarjetas.filter((t) => t.salud.color !== "verde").length;
  const filtrado = !!q || !!sp.salud;

  const qs = (extra: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const v = { q: q || undefined, cerrados: verCerrados ? "1" : undefined, salud: sp.salud, ...extra };
    for (const [k, x] of Object.entries(v)) if (x) u.set(k, x);
    const t = u.toString();
    return `/proyectos${t ? `?${t}` : ""}`;
  };

  return (
    <>
      <Encabezado
        titulo="Proyectos"
        subtitulo={`${tarjetas.length} proyecto(s)${conAlerta ? ` · ${conAlerta} con alertas` : ""}`}
        acciones={
          socio && (
            <Link href="/proyectos/nuevo" className="btn-primary">
              + Nuevo proyecto
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <form className="flex-1" role="search">
          {verCerrados && <input type="hidden" name="cerrados" value="1" />}
          {sp.salud && <input type="hidden" name="salud" value={sp.salud} />}
          <input name="q" defaultValue={q} placeholder="Buscar por proyecto, cliente o tecnología…" className="input" aria-label="Buscar proyectos" />
        </form>
        <div className="flex flex-wrap gap-1.5">
          <Link href={qs({ salud: sp.salud === "amarillo" ? undefined : "amarillo" })} className={sp.salud === "amarillo" ? "btn-secondary btn-sm border-k-warn/50" : "btn-ghost btn-sm"}>
            Con alertas
          </Link>
          <Link href={qs({ salud: sp.salud === "rojo" ? undefined : "rojo" })} className={sp.salud === "rojo" ? "btn-secondary btn-sm border-k-danger/50" : "btn-ghost btn-sm"}>
            En rojo
          </Link>
          <Link href={qs({ cerrados: verCerrados ? undefined : "1" })} className={verCerrados ? "btn-secondary btn-sm" : "btn-ghost btn-sm"}>
            {verCerrados ? "Ocultar cerrados" : "Ver cerrados"}
          </Link>
        </div>
      </div>
      {proyectos.length === 0 && !filtrado ? (
        <Vacio
          titulo="Todavía no hay proyectos"
          texto={socio ? "Creá el primer proyecto para empezar a gestionar cobros, enlaces, monitoreo y checklists." : "Todavía no tenés proyectos asignados."}
          accion={
            socio && (
              <Link href="/proyectos/nuevo" className="btn-primary">
                + Nuevo proyecto
              </Link>
            )
          }
        />
      ) : (
        <KanbanProyectos columnas={columnas} inicial={inicial} tarjetas={tarjetas} editable={socio && !filtrado} />
      )}
      {socio && filtrado && <p className="mt-2 text-xs text-k-dim">Con filtros activos el tablero es de sólo lectura (para no alterar el orden de los proyectos ocultos).</p>}
    </>
  );
}

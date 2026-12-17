import type { Metadata } from "next";
import type { Prisma, TipoEnlace } from "@prisma/client";
import { requierePanel } from "@/lib/auth/sesion";
import { filtroProyectosVisibles } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { Encabezado, Tabs, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { CamposEnlace, FilaEnlace } from "@/components/panel/Enlaces";
import { TIPO_ENLACE } from "@/lib/etiquetas";
import { guardarEnlace } from "./acciones";

export const metadata: Metadata = { title: "Enlaces" };

export default async function EnlacesPage({ searchParams }: { searchParams: Promise<{ tipo?: string; q?: string }> }) {
  const s = await requierePanel();
  const sp = await searchParams;
  const tipo = sp.tipo && sp.tipo in TIPO_ENLACE ? (sp.tipo as TipoEnlace) : null;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const visibles = filtroProyectosVisibles(s);
  const base: Prisma.EnlaceWhereInput = { proyecto: visibles };
  const where: Prisma.EnlaceWhereInput = {
    ...base,
    ...(tipo ? { tipo } : {}),
    ...(q
      ? {
          OR: [
            { titulo: { contains: q, mode: "insensitive" } },
            { url: { contains: q, mode: "insensitive" } },
            { notas: { contains: q, mode: "insensitive" } },
            { proyecto: { nombre: { contains: q, mode: "insensitive" } } },
            { proyecto: { cliente: { nombre: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
  const [enlaces, conteo, proyectos] = await Promise.all([
    prisma.enlace.findMany({ where, include: { proyecto: { select: { id: true, nombre: true } } }, orderBy: [{ proyecto: { nombre: "asc" } }, { tipo: "asc" }, { titulo: "asc" }], take: 500 }),
    prisma.enlace.groupBy({ by: ["tipo"], where: base, _count: { _all: true } }),
    prisma.proyecto.findMany({ where: { ...visibles, estado: { not: "CERRADO" } }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  const total = conteo.reduce((a, c) => a + c._count._all, 0);
  const href = (t?: string) => {
    const u = new URLSearchParams();
    if (t) u.set("tipo", t);
    if (q) u.set("q", q);
    const x = u.toString();
    return `/enlaces${x ? `?${x}` : ""}`;
  };

  return (
    <>
      <Encabezado
        titulo="Enlaces"
        subtitulo="Directorio de todos los entornos, repositorios y herramientas del estudio."
        acciones={
          <AbrirDialogo boton="+ Enlace" titulo="Nuevo enlace">
            <FormAccion action={guardarEnlace}>
              <CamposEnlace proyectos={proyectos.map((p) => ({ valor: p.id, texto: p.nombre }))} />
              <div className="flex justify-end">
                <BotonEnviar>Guardar</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        }
      />
      <form className="mb-3" role="search">
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        <input name="q" defaultValue={q} placeholder="Buscar por título, URL, proyecto o cliente…" className="input" aria-label="Buscar enlaces" />
      </form>
      <Tabs
        activo={tipo ?? "TODOS"}
        items={[
          { valor: "TODOS", texto: "Todos", href: href(), cantidad: total },
          ...(Object.keys(TIPO_ENLACE) as TipoEnlace[]).map((t) => ({ valor: t, texto: TIPO_ENLACE[t], href: href(t), cantidad: conteo.find((c) => c.tipo === t)?._count._all ?? 0 })),
        ]}
      />
      {enlaces.length === 0 ? (
        <Vacio titulo={q || tipo ? "Sin resultados" : "Todavía no hay enlaces"} texto={q || tipo ? "Probá con otra búsqueda o tipo." : "Cargá los enlaces desde la ficha de cada proyecto o con el botón “+ Enlace”."} />
      ) : (
        <div className="card px-4 sm:px-5">
          <ul className="divide-y divide-k-border">
            {enlaces.map((e) => (
              <FilaEnlace key={e.id} e={e} proyecto={e.proyecto} />
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

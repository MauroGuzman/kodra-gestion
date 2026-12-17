import type { Metadata } from "next";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { Encabezado, Seccion } from "@/components/ui/Basicos";
import { ListaCostos, ListaRenovaciones } from "@/components/panel/Servicios";
import { esPeriodo, nombrePeriodoCap, periodoActual } from "@/lib/fechas";

export const metadata: Metadata = { title: "Costos y renovaciones" };

export default async function ServiciosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const periodo = esPeriodo(sp.mes) ? sp.mes! : periodoActual();
  const [costos, renovaciones, cfg] = await Promise.all([
    prisma.costoServicio.findMany({
      where: { proyecto: { estado: { not: "CERRADO" } } },
      include: { consumos: { where: { periodo } }, proyecto: { select: { id: true, nombre: true } } },
      orderBy: [{ activo: "desc" }, { modalidad: "desc" }, { nombre: "asc" }],
    }),
    prisma.renovacion.findMany({ where: { activa: true }, include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } }, orderBy: { vencimiento: "asc" } }),
    getConfig("alertas"),
  ]);
  const faltan = costos.filter((c) => c.activo && c.modalidad === "VARIABLE" && c.consumos.length === 0).length;
  return (
    <>
      <Encabezado titulo="Costos de servicios y renovaciones" subtitulo="Servicios de terceros por proyecto para trasladar al cliente, y vencimientos de dominios, hosting, SSL y licencias." />
      <form className="mb-4 flex items-center gap-2">
        <label className="text-sm text-k-muted" htmlFor="mes">
          Mes de consumos
        </label>
        <input id="mes" type="month" name="mes" defaultValue={periodo} className="input w-auto" />
        <button className="btn-secondary btn-sm">Ver</button>
      </form>
      <div className="grid gap-5 xl:grid-cols-2">
        <Seccion titulo={`Costos · ${nombrePeriodoCap(periodo)}${faltan ? ` · faltan ${faltan} por cargar` : ""}`}>
          <p className="mb-3 text-xs text-k-dim">La consolidación en cobro se hace desde la ficha de cada proyecto (sección Costos).</p>
          <ListaCostos costos={costos} periodo={periodo} mostrarProyecto />
        </Seccion>
        <Seccion titulo="Renovaciones activas">
          <ListaRenovaciones items={renovaciones} mostrarProyecto diasAviso={cfg.diasRenovacion} />
        </Seccion>
      </div>
    </>
  );
}

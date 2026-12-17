import Link from "next/link";
import type { EstadoLead } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Tabs, Vacio } from "@/components/ui/Basicos";
import { BotonConfirmar, BotonEnviar, CampoArea, CampoSelect, FormAccion } from "@/components/ui/Form";
import { ESTADO_LEAD, opciones } from "@/lib/etiquetas";
import { formatFechaHora } from "@/lib/fechas";
import { actualizarLead, convertirLead, eliminarLead } from "../acciones";

export const metadata = { title: "Leads y consultas" };

const CLASE: Record<EstadoLead, string> = { NUEVA: "badge-warn", CONTACTADA: "badge-info", GANADA: "badge-ok", ARCHIVADA: "badge" };

export default async function Leads({ searchParams }: { searchParams: Promise<{ estado?: string; socio?: string }> }) {
  const sp = await searchParams;
  const estado = sp.estado && sp.estado in ESTADO_LEAD ? (sp.estado as EstadoLead) : sp.estado === "todas" ? null : "NUEVA";
  const [leads, conteo, socios] = await Promise.all([
    prisma.lead.findMany({ where: { ...(estado ? { estado } : {}), ...(sp.socio ? { socioAsignadoId: sp.socio } : {}) }, include: { socioAsignado: { select: { nombre: true } }, cliente: { select: { id: true, nombre: true } } }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.lead.groupBy({ by: ["estado"], _count: { _all: true } }),
    prisma.user.findMany({ where: { rol: "SOCIO", activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  const cant = (e: EstadoLead) => conteo.find((c) => c.estado === e)?._count._all ?? 0;
  const optsSocios = socios.map((s) => ({ valor: s.id, texto: s.nombre }));

  return (
    <>
      <Tabs
        activo={estado ?? "todas"}
        items={[
          ...(Object.keys(ESTADO_LEAD) as EstadoLead[]).map((e) => ({ valor: e, texto: `${ESTADO_LEAD[e]}s`, href: `/web/leads?estado=${e}`, cantidad: cant(e) })),
          { valor: "todas", texto: "Todas", href: "/web/leads?estado=todas", cantidad: conteo.reduce((a, c) => a + c._count._all, 0) },
        ]}
      />
      {leads.length === 0 ? (
        <Vacio titulo="Sin consultas en esta bandeja" texto="Las consultas del formulario de contacto del sitio llegan aquí y por email a los tres socios." />
      ) : (
        <ul className="space-y-3">
          {leads.map((l) => (
            <li key={l.id} className="card-pad">
              <div className="flex flex-col gap-3 lg:flex-row">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {l.nombre}
                    {l.empresa && <span className="text-sm font-normal text-k-muted">· {l.empresa}</span>}
                    <span className={CLASE[l.estado]}>{ESTADO_LEAD[l.estado]}</span>
                  </p>
                  <p className="text-xs text-k-muted">
                    <a href={`mailto:${l.email}`} className="link">
                      {l.email}
                    </a>
                    {l.telefono && (
                      <>
                        {" · "}
                        <a href={`https://wa.me/${l.telefono.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="link">
                          {l.telefono}
                        </a>
                      </>
                    )}
                    {" · "}
                    {formatFechaHora(l.createdAt)}
                    {l.socioAsignado && ` · a cargo de ${l.socioAsignado.nombre}`}
                  </p>
                  <p className="mt-2 whitespace-pre-line rounded-lg bg-k-bg2 p-3 text-sm">{l.mensaje}</p>
                  {l.cliente && (
                    <p className="mt-2 text-xs">
                      Convertido en cliente:{" "}
                      <Link href={`/clientes/${l.cliente.id}`} className="link">
                        {l.cliente.nombre}
                      </Link>
                    </p>
                  )}
                </div>
                <div className="w-full space-y-2 lg:w-72">
                  <FormAccion action={actualizarLead} className="space-y-2" mostrarExito={false}>
                    <input type="hidden" name="id" value={l.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <CampoSelect nombre="estado" etiqueta="Estado" opciones={opciones(ESTADO_LEAD)} defecto={l.estado} />
                      <CampoSelect nombre="socioAsignadoId" etiqueta="A cargo" opciones={optsSocios} defecto={l.socioAsignadoId ?? ""} vacio="Sin asignar" />
                    </div>
                    <CampoArea nombre="notas" etiqueta="Notas internas" defecto={l.notas} filas={2} />
                    <BotonEnviar className="btn-secondary btn-sm w-full">Guardar</BotonEnviar>
                  </FormAccion>
                  <div className="flex gap-1.5">
                    {!l.clienteId && (
                      <BotonConfirmar action={convertirLead} campos={{ id: l.id }} titulo="Convertir en cliente potencial" mensaje={`Se creará el cliente potencial "${l.empresa || l.nombre}" con los datos de contacto y la consulta como nota interna.`} textoConfirmar="Convertir" peligro={false} className="btn-primary btn-sm flex-1">
                        Convertir en cliente
                      </BotonConfirmar>
                    )}
                    <BotonConfirmar action={eliminarLead} campos={{ id: l.id }} titulo="Eliminar consulta" mensaje="¿Eliminar definitivamente esta consulta? Para conservarla, archivala." textoConfirmar="Eliminar" className="btn-ghost btn-sm">
                      Eliminar
                    </BotonConfirmar>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

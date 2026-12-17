import type { Metadata } from "next";
import Link from "next/link";
import type { Plan } from "@prisma/client";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Kpi, Seccion, TablaWrap, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoCheck, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { formatMonto, formatNumero, totalesPorMoneda } from "@/lib/dinero";
import { formatFecha } from "@/lib/fechas";
import { suscripcionesARevisar } from "@/modules/planes/servicio";
import { accionGenerarMensualidades, accionRevisada, guardarPlan } from "./acciones";

export const metadata: Metadata = { title: "Planes de mantenimiento" };

function CamposPlan({ p }: { p?: Plan }) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Campo nombre="nombre" etiqueta="Nombre" defecto={p?.nombre} placeholder="Mantenimiento Básico" requerido />
      <CampoArea nombre="alcance" etiqueta="Alcance incluido" defecto={p?.alcance} filas={4} requerido placeholder="Monitoreo 24/7, 2 h de cambios menores, backups semanales…" />
      <div className="grid grid-cols-2 gap-3">
        <CampoImporte nombre="precio" etiqueta="Precio de lista" defecto={p ? formatNumero(p.precio) : undefined} requerido />
        <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "ARS" }, { valor: "USD", texto: "USD" }]} defecto={p?.moneda ?? "ARS"} />
      </div>
      <CampoCheck nombre="activo" etiqueta="Activo (disponible para nuevas suscripciones)" defecto={p?.activo ?? true} />
    </>
  );
}

export default async function PlanesPage() {
  await requiereSocio();
  const [planes, subs, revisar] = await Promise.all([
    prisma.plan.findMany({ orderBy: [{ activo: "desc" }, { nombre: "asc" }], include: { _count: { select: { suscripciones: { where: { activa: true } } } } } }),
    prisma.suscripcion.findMany({ where: { activa: true }, include: { plan: true, proyecto: { include: { cliente: { select: { nombre: true } } } } }, orderBy: { diaCobro: "asc" } }),
    suscripcionesARevisar(),
  ]);
  const mrr = totalesPorMoneda(subs, (s) => s.tarifa, (s) => s.moneda);
  return (
    <>
      <Encabezado
        titulo="Planes de mantenimiento"
        subtitulo="Catálogo, suscripciones activas e ingreso recurrente. Las mensualidades se generan solas cada día."
        acciones={
          <>
            <FormAccion action={accionGenerarMensualidades} className="inline">
              <BotonEnviar className="btn-secondary" pendiente="Generando…">
                Generar mensualidades ahora
              </BotonEnviar>
            </FormAccion>
            <AbrirDialogo boton="+ Plan" titulo="Nuevo plan">
              <FormAccion action={guardarPlan}>
                <CamposPlan />
                <div className="flex justify-end">
                  <BotonEnviar>Crear plan</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Ingreso recurrente mensual" tono="ok" valor={formatMonto(mrr.ARS, "ARS")} detalle={!mrr.USD.isZero() ? `+ ${formatMonto(mrr.USD, "USD")}` : undefined} />
        <Kpi etiqueta="Suscripciones activas" valor={subs.length} />
        <Kpi etiqueta="Planes en catálogo" valor={planes.filter((p) => p.activo).length} />
        <Kpi etiqueta="Tarifas a revisar" tono={revisar.length ? "warn" : "ok"} valor={revisar.length} />
      </div>
      {revisar.length > 0 && (
        <Seccion titulo="Corresponde revisar el precio" className="mb-5 border-k-warn/40">
          <ul className="divide-y divide-k-border">
            {revisar.map(({ s, revisarEl }) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <Link href={`/proyectos/${s.proyecto.id}?s=plan`} className="flex-1 hover:text-k-mint">
                  {s.proyecto.nombre} · {s.plan.nombre} · <span className="num">{formatMonto(s.tarifa, s.moneda)}</span>
                  <span className="block text-xs text-k-dim">Última revisión {formatFecha(s.ultimaRevision)} · tocaba el {formatFecha(revisarEl)}</span>
                </Link>
                <Link href={`/proyectos/${s.proyecto.id}?s=plan`} className="btn-secondary btn-sm">
                  Actualizar tarifa
                </Link>
                <BotonConfirmar action={accionRevisada} campos={{ id: s.id }} titulo="Revisada sin cambios" mensaje="Se posterga la alerta." textoConfirmar="Confirmar" peligro={false} className="btn-ghost btn-sm">
                  Sin cambios
                </BotonConfirmar>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      <div className="grid gap-5 xl:grid-cols-5">
        <Seccion titulo="Catálogo" className="xl:col-span-2">
          {planes.length === 0 ? (
            <Vacio titulo="Sin planes" texto="Creá los planes de mantenimiento que ofrece Kodra." />
          ) : (
            <ul className="space-y-3">
              {planes.map((p) => (
                <li key={p.id} className="rounded-lg border border-k-border p-3">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{p.nombre}</span>
                    <span className={p.activo ? "badge-ok" : "badge-mute"}>{p.activo ? "Activo" : "Inactivo"}</span>
                    <span className="ml-auto num">{formatMonto(p.precio, p.moneda)}</span>
                  </div>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-k-muted">{p.alcance}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-k-dim">{p._count.suscripciones} suscripción(es) activa(s)</span>
                    <AbrirDialogo boton="Editar" titulo="Editar plan" className="btn-ghost btn-sm">
                      <FormAccion action={guardarPlan}>
                        <CamposPlan p={p} />
                        <div className="flex justify-end">
                          <BotonEnviar>Guardar</BotonEnviar>
                        </div>
                      </FormAccion>
                    </AbrirDialogo>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <Seccion titulo="Suscripciones activas" className="xl:col-span-3">
          {subs.length === 0 ? (
            <Vacio titulo="Sin suscripciones" texto="Suscribí proyectos desde su ficha (sección Plan)." />
          ) : (
            <TablaWrap>
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Proyecto</th>
                    <th>Plan</th>
                    <th className="text-right">Día</th>
                    <th className="text-right">Tarifa</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/proyectos/${s.proyectoId}?s=plan`} className="hover:text-k-mint">
                          {s.proyecto.nombre}
                        </Link>
                        <span className="block text-xs text-k-dim">{s.proyecto.cliente.nombre}</span>
                      </td>
                      <td>{s.plan.nombre}</td>
                      <td className="num text-right">{s.diaCobro}</td>
                      <td className="num text-right">{formatMonto(s.tarifa, s.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaWrap>
          )}
        </Seccion>
      </div>
    </>
  );
}

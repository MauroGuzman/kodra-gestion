import { prisma } from "@/lib/db";
import { Seccion, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { formatMonto, formatNumero } from "@/lib/dinero";
import { aISO, formatFecha, hoy, sumarMeses } from "@/lib/fechas";
import { getConfig } from "@/lib/config";
import { accionFinalizar, accionGenerarMensualidades, accionRevisada, accionSuscribir, accionTarifa } from "@/app/(panel)/planes/acciones";

export async function SeccionPlan({ proyectoId }: { proyectoId: string }) {
  const [subs, planes, cfg] = await Promise.all([
    prisma.suscripcion.findMany({ where: { proyectoId }, include: { plan: true, historial: { orderBy: { createdAt: "desc" } } }, orderBy: { createdAt: "desc" } }),
    prisma.plan.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }),
    getConfig("planes"),
  ]);
  return (
    <Seccion
      titulo="Plan de mantenimiento"
      acciones={
        <>
          <FormAccion action={accionGenerarMensualidades} className="inline">
            <input type="hidden" name="proyectoId" value={proyectoId} />
            <BotonEnviar className="btn-ghost btn-sm" pendiente="Generando…">
              Generar mensualidades ahora
            </BotonEnviar>
          </FormAccion>
          <AbrirDialogo boton="+ Suscribir a un plan" titulo="Suscribir a un plan" className="btn-primary btn-sm">
            {planes.length === 0 ? (
              <p className="text-sm text-k-muted">
                Primero creá planes en <a className="link" href="/planes">Planes</a>.
              </p>
            ) : (
              <FormAccion action={accionSuscribir}>
                <input type="hidden" name="proyectoId" value={proyectoId} />
                <CampoSelect nombre="planId" etiqueta="Plan" opciones={planes.map((p) => ({ valor: p.id, texto: `${p.nombre} · ${formatMonto(p.precio, p.moneda)}` }))} vacio="Elegí…" requerido />
                <div className="grid gap-3 sm:grid-cols-2">
                  <CampoImporte nombre="tarifa" etiqueta="Tarifa personalizada" requerido ayuda="Podés respetar el precio de lista o ajustarlo." />
                  <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "ARS" }, { valor: "USD", texto: "USD" }]} defecto="ARS" />
                  <Campo nombre="diaCobro" etiqueta="Día fijo de cobro (1-28)" tipo="number" min={1} max={28} defecto={10} requerido />
                  <Campo nombre="fechaInicio" etiqueta="Inicio" tipo="date" defecto={hoy()} requerido />
                </div>
                <div className="flex justify-end">
                  <BotonEnviar>Suscribir</BotonEnviar>
                </div>
              </FormAccion>
            )}
          </AbrirDialogo>
        </>
      }
    >
      {subs.length === 0 ? (
        <Vacio titulo="Sin plan de mantenimiento" texto="Suscribí el proyecto para que las mensualidades se generen solas cada mes." />
      ) : (
        <div className="space-y-4">
          {subs.map((s) => {
            const revisar = sumarMeses(aISO(s.ultimaRevision)!, s.revisarCadaMeses ?? cfg.revisarCadaMeses);
            const toca = s.activa && revisar <= hoy();
            return (
              <div key={s.id} className="rounded-xl border border-k-border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{s.plan.nombre}</span>
                  <span className={s.activa ? "badge-ok" : "badge-mute"}>{s.activa ? "Activo" : `Finalizado ${formatFecha(s.fechaFin)}`}</span>
                  {toca && <span className="badge-warn">Revisar precio</span>}
                </div>
                <p className="num mt-1 text-lg font-semibold">
                  {formatMonto(s.tarifa, s.moneda)} <span className="text-sm font-normal text-k-muted">/ mes · día {s.diaCobro}</span>
                </p>
                <p className="text-xs text-k-dim">
                  Desde {formatFecha(s.fechaInicio)} · última revisión {formatFecha(s.ultimaRevision)} · próxima revisión {formatFecha(revisar)}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-k-muted">{s.plan.alcance}</p>
                {s.activa && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <AbrirDialogo boton="Actualizar tarifa" titulo="Actualizar tarifa" className="btn-secondary btn-sm">
                      <FormAccion action={accionTarifa}>
                        <input type="hidden" name="id" value={s.id} />
                        <CampoImporte nombre="tarifa" etiqueta={`Nueva tarifa (${s.moneda})`} defecto={formatNumero(s.tarifa)} requerido />
                        <Campo nombre="vigenteDesde" etiqueta="Vigente desde" tipo="date" defecto={hoy()} requerido />
                        <CampoArea nombre="motivo" etiqueta="Motivo" filas={2} placeholder="Ajuste por inflación, más alcance…" />
                        <div className="flex justify-end">
                          <BotonEnviar>Guardar</BotonEnviar>
                        </div>
                      </FormAccion>
                    </AbrirDialogo>
                    {toca && (
                      <BotonConfirmar action={accionRevisada} campos={{ id: s.id }} titulo="Revisada sin cambios" mensaje="Se posterga la alerta de revisión de precio." textoConfirmar="Confirmar" peligro={false} className="btn-ghost btn-sm">
                        Revisada sin cambios
                      </BotonConfirmar>
                    )}
                    <AbrirDialogo boton="Finalizar plan" titulo="Finalizar plan" className="btn-ghost btn-sm">
                      <FormAccion action={accionFinalizar}>
                        <input type="hidden" name="id" value={s.id} />
                        <Campo nombre="fechaFin" etiqueta="Fecha de fin" tipo="date" defecto={hoy()} requerido />
                        <p className="text-xs text-k-dim">No se generarán mensualidades posteriores a esta fecha.</p>
                        <div className="flex justify-end">
                          <BotonEnviar className="btn-danger">Finalizar</BotonEnviar>
                        </div>
                      </FormAccion>
                    </AbrirDialogo>
                  </div>
                )}
                {s.historial.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-k-muted">Historial de tarifas ({s.historial.length})</summary>
                    <ul className="mt-2 space-y-1 text-xs">
                      {s.historial.map((h) => (
                        <li key={h.id} className="num">
                          {formatFecha(h.vigenteDesde)}: {formatMonto(h.tarifaAnterior, h.moneda)} → {formatMonto(h.tarifaNueva, h.moneda)}
                          {h.motivo && <span className="text-k-dim"> · {h.motivo}</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Seccion>
  );
}

import Link from "next/link";
import type { PedidoCambio } from "@prisma/client";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { ESTADO_CAMBIO } from "@/lib/etiquetas";
import { formatFechaHora } from "@/lib/fechas";
import { formatMonto, formatNumero } from "@/lib/dinero";
import { accionEntregar, accionPresupuestar, accionResponder } from "@/app/(panel)/cambios/acciones";
import { Vacio } from "@/components/ui/Basicos";

const CLASE: Record<string, string> = { PEDIDO: "badge-info", PRESUPUESTADO: "badge-warn", APROBADO: "badge-ok", RECHAZADO: "badge-danger", ENTREGADO: "badge-mute" };

export function ListaCambios({ items, mostrarProyecto = true }: { items: Array<PedidoCambio & { proyecto: { id: string; nombre: string; cliente: { nombre: string } } }>; mostrarProyecto?: boolean }) {
  if (items.length === 0) return <Vacio titulo="Sin pedidos de cambio" />;
  return (
    <ul className="space-y-3">
      {items.map((c) => (
        <li key={c.id} className="rounded-xl border border-k-border bg-k-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{c.titulo}</span>
            <span className={CLASE[c.estado]}>{ESTADO_CAMBIO[c.estado]}</span>
            <span className="badge-mute">{c.origen === "PORTAL" ? "Pedido desde el portal" : "Cargado por Kodra"}</span>
          </div>
          {mostrarProyecto && (
            <p className="text-xs text-k-dim">
              <Link href={`/proyectos/${c.proyecto.id}?s=cambios`} className="hover:text-k-mint">
                {c.proyecto.nombre}
              </Link>{" "}
              · {c.proyecto.cliente.nombre}
            </p>
          )}
          <p className="mt-2 whitespace-pre-wrap text-sm text-k-muted">{c.descripcion}</p>
          {c.monto && c.moneda && (
            <p className="num mt-2 text-sm">
              Presupuesto: <b>{formatMonto(c.monto, c.moneda)}</b> · plazo estimado {c.plazoDias} día(s)
            </p>
          )}
          <p className="mt-1 text-xs text-k-dim">
            Pedido {formatFechaHora(c.createdAt)}
            {c.presupuestadoAt && ` · presupuestado ${formatFechaHora(c.presupuestadoAt)}`}
            {c.respondidoAt && ` · respondido ${formatFechaHora(c.respondidoAt)}`}
            {c.entregadoAt && ` · entregado ${formatFechaHora(c.entregadoAt)}`}
          </p>
          {c.respuestaNota && <p className="mt-1 text-xs text-k-muted">Nota: {c.respuestaNota}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {(c.estado === "PEDIDO" || c.estado === "PRESUPUESTADO" || c.estado === "RECHAZADO") && (
              <AbrirDialogo boton={c.estado === "PEDIDO" ? "Presupuestar" : "Re-presupuestar"} titulo="Presupuesto" className="btn-primary btn-sm">
                <FormAccion action={accionPresupuestar}>
                  <input type="hidden" name="id" value={c.id} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <CampoImporte nombre="monto" etiqueta="Monto" defecto={c.monto ? formatNumero(c.monto) : undefined} requerido />
                    <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "ARS" }, { valor: "USD", texto: "USD" }]} defecto={c.moneda ?? "ARS"} />
                    <Campo nombre="plazoDias" etiqueta="Plazo estimado (días)" tipo="number" defecto={c.plazoDias ?? 7} min={1} requerido />
                    <Campo nombre="vencimientoCobroDias" etiqueta="Vencimiento del cobro (días tras aprobar)" tipo="number" defecto={c.vencimientoCobroDias} min={0} />
                  </div>
                  <div className="flex justify-end">
                    <BotonEnviar>Guardar presupuesto</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
            )}
            {c.estado === "PRESUPUESTADO" && (
              <>
                <BotonConfirmar action={accionResponder} campos={{ id: c.id, decision: "aprobar" }} titulo="Aprobar presupuesto" mensaje="Se generará automáticamente el cobro en el proyecto." conMotivo="Nota (opcional)" textoConfirmar="Aprobar" peligro={false} className="btn-secondary btn-sm">
                  Aprobar
                </BotonConfirmar>
                <BotonConfirmar action={accionResponder} campos={{ id: c.id, decision: "rechazar" }} titulo="Rechazar presupuesto" mensaje="El pedido queda rechazado (se puede volver a presupuestar)." conMotivo="Motivo" textoConfirmar="Rechazar" className="btn-ghost btn-sm">
                  Rechazar
                </BotonConfirmar>
              </>
            )}
            {c.estado === "APROBADO" && (
              <BotonConfirmar action={accionEntregar} campos={{ id: c.id }} titulo="Marcar como entregado" mensaje="Queda registrado en la bitácora." textoConfirmar="Entregado" peligro={false} className="btn-secondary btn-sm">
                Marcar entregado
              </BotonConfirmar>
            )}
            {c.cobroId && (
              <Link href={`/proyectos/${c.proyectoId}?s=cobros`} className="btn-ghost btn-sm">
                Ver cobro generado
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

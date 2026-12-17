import { cotizacionVigente } from "@/modules/cotizacion/servicio";
import { getConfig } from "@/lib/config";
import { formatFecha, hoy } from "@/lib/fechas";
import { formatCotizacion } from "@/lib/dinero";
import { AbrirDialogo, BotonEnviar, Campo, CampoImporte, FormAccion } from "@/components/ui/Form";
import { accionCotizacionAuto, accionCotizacionManual } from "@/app/(panel)/cobros/acciones";

/** Cotización del dólar actualizable (RF-PAN-03, RF-COB-06). */
export async function WidgetCotizacion() {
  const [c, cfg] = await Promise.all([cotizacionVigente(), getConfig("cotizacion")]);
  const desactualizada = !c || c.fecha.toISOString().slice(0, 10) !== hoy();
  return (
    <AbrirDialogo
      className={`btn-secondary ${desactualizada ? "border-k-warn/50" : ""}`}
      titulo="Cotización del dólar"
      boton={
        <span className="num">
          USD {cfg.casa} {c ? `$ ${formatCotizacion(cfg.valor === "compra" ? c.compra : c.venta)}` : "sin datos"}
          {desactualizada && <span className="ml-1 text-amber-300">•</span>}
        </span>
      }
    >
      <div className="space-y-4">
        {c ? (
          <div className="rounded-lg bg-k-bg2 p-3 text-sm">
            <p>
              Compra <span className="num font-semibold">$ {formatCotizacion(c.compra)}</span> · Venta <span className="num font-semibold">$ {formatCotizacion(c.venta)}</span>
            </p>
            <p className="text-xs text-k-dim">
              {formatFecha(c.fecha)} · {c.fuente === "MANUAL" ? "carga manual" : "descarga automática"} · dólar {c.casa} · se usa el valor de {cfg.valor}
            </p>
          </div>
        ) : (
          <p className="text-sm text-amber-300">Todavía no hay cotizaciones cargadas.</p>
        )}
        <FormAccion action={accionCotizacionAuto}>
          <BotonEnviar className="btn-secondary w-full" pendiente="Descargando…">
            Actualizar ahora desde el servicio público
          </BotonEnviar>
        </FormAccion>
        <FormAccion action={accionCotizacionManual} className="space-y-3 border-t border-k-border pt-4">
          <p className="text-xs text-k-muted">Ajuste o carga manual (queda auditada y no se pisa con la descarga automática del día).</p>
          <Campo nombre="fecha" etiqueta="Fecha" tipo="date" defecto={hoy()} requerido />
          <div className="grid grid-cols-2 gap-3">
            <CampoImporte nombre="compra" etiqueta="Compra" placeholder="1.150,50" requerido />
            <CampoImporte nombre="venta" etiqueta="Venta" placeholder="1.190,00" requerido />
          </div>
          <BotonEnviar>Guardar cotización</BotonEnviar>
        </FormAccion>
      </div>
    </AbrirDialogo>
  );
}

import type { Metadata } from "next";
import { getConfig } from "@/lib/config";
import { Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, Campo, CampoArea, CampoSelect, FormAccion } from "@/components/ui/Form";
import { guardarParametros } from "../acciones";

export const metadata: Metadata = { title: "Parámetros" };

export default async function ParametrosPage() {
  const [soc, cot, pla, ale, mon, seg, wa] = await Promise.all([
    getConfig("sociedad"),
    getConfig("cotizacion"),
    getConfig("planes"),
    getConfig("alertas"),
    getConfig("monitoreo"),
    getConfig("seguridad"),
    getConfig("whatsapp"),
  ]);
  return (
    <FormAccion action={guardarParametros} className="grid gap-5 xl:grid-cols-2">
      <Seccion titulo="Datos del estudio (recibos y comprobantes)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nombre="nombre" etiqueta="Nombre" defecto={soc.nombre} requerido />
          <Campo nombre="razonSocial" etiqueta="Razón social" defecto={soc.razonSocial} />
          <Campo nombre="cuit" etiqueta="CUIT" defecto={soc.cuit} />
          <Campo nombre="domicilio" etiqueta="Domicilio" defecto={soc.domicilio} />
        </div>
      </Seccion>
      <Seccion titulo="Cotización del dólar">
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelect
            nombre="casa"
            etiqueta="Tipo de dólar"
            opciones={["oficial", "blue", "bolsa", "contadoconliqui", "tarjeta", "mayorista", "cripto"].map((v) => ({ valor: v, texto: v === "contadoconliqui" ? "CCL" : v.charAt(0).toUpperCase() + v.slice(1) }))}
            defecto={cot.casa}
          />
          <CampoSelect nombre="valor" etiqueta="Valor a usar" opciones={[{ valor: "venta", texto: "Venta" }, { valor: "compra", texto: "Compra" }]} defecto={cot.valor} />
        </div>
        <p className="mt-2 text-xs text-k-dim">Se descarga cada día desde dolarapi.com; siempre se puede ajustar o cargar a mano.</p>
      </Seccion>
      <Seccion titulo="Planes, vencimientos y renovaciones">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nombre="revisarCadaMeses" etiqueta="Revisar tarifa de planes cada (meses)" tipo="number" defecto={pla.revisarCadaMeses} min={1} max={36} />
          <Campo nombre="diasAnticipacion" etiqueta="Generar mensualidades con anticipación (días)" tipo="number" defecto={pla.diasAnticipacion} min={0} max={31} />
          <Campo nombre="diasPorVencer" etiqueta="Alerta 'por vencer' (días)" tipo="number" defecto={ale.diasPorVencer} min={1} max={60} />
          <Campo nombre="diasRenovacion" etiqueta="Aviso de renovaciones (días antes)" tipo="number" defecto={ale.diasRenovacion} min={1} max={180} />
        </div>
      </Seccion>
      <Seccion titulo="Monitoreo">
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo nombre="umbralFallos" etiqueta="Fallos seguidos para incidente" tipo="number" defecto={mon.umbralFallos} min={1} max={20} />
          <Campo nombre="timeoutSeg" etiqueta="Timeout (segundos)" tipo="number" defecto={mon.timeoutSeg} min={3} max={60} />
          <Campo nombre="diasAlertaSsl" etiqueta="Alerta SSL (días)" tipo="number" defecto={mon.diasAlertaSsl} min={1} max={90} />
        </div>
      </Seccion>
      <Seccion titulo="Seguridad de acceso">
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo nombre="maxIntentos" etiqueta="Intentos fallidos máx." tipo="number" defecto={seg.maxIntentos} min={3} max={20} />
          <Campo nombre="ventanaMinutos" etiqueta="Ventana (min)" tipo="number" defecto={seg.ventanaMinutos} min={1} max={120} />
          <Campo nombre="bloqueoMinutos" etiqueta="Bloqueo (min)" tipo="number" defecto={seg.bloqueoMinutos} min={1} max={1440} />
        </div>
      </Seccion>
      <Seccion titulo="Mensajes de WhatsApp">
        <CampoArea nombre="plantillaRecordatorio" etiqueta="Recordatorio de pago" defecto={wa.plantillaRecordatorio} ayuda="Variables: {cliente} {proyecto} {concepto} {monto} {vencimiento}" />
        <div className="h-3" />
        <CampoArea nombre="plantillaRecibo" etiqueta="Envío de recibo" defecto={wa.plantillaRecibo} ayuda="Variables: {cliente} {numero} {monto} {enlace}" />
      </Seccion>
      <div className="xl:col-span-2">
        <BotonEnviar>Guardar parámetros</BotonEnviar>
      </div>
    </FormAccion>
  );
}

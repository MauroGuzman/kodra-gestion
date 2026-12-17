import type { Proyecto } from "@prisma/client";
import Link from "next/link";
import { Kpi, Seccion, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, Campo, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { TIPO_COBRO, opciones } from "@/lib/etiquetas";
import { hoy } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { filasCobros, opcionesCuentas } from "@/modules/cobros/consultas";
import { saldoPorMoneda } from "@/modules/clientes/servicio";
import { TablaCobros } from "@/app/(panel)/cobros/TablaCobros";
import { accionAnularCobro, accionCrearCobro, accionEditarCobro, accionEmitirRecibo, accionReabrirCobro, accionRegistrarPago } from "@/app/(panel)/cobros/acciones";

export async function SeccionCobros({ proyecto }: { proyecto: Proyecto }) {
  const [filas, cuentas, saldo] = await Promise.all([
    filasCobros({ proyectoId: proyecto.id }, { fechaVencimiento: "desc" }),
    opcionesCuentas(),
    saldoPorMoneda({ proyectoId: proyecto.id }),
  ]);
  const cobrado = filas.reduce((a, f) => ({ ...a, [f.moneda]: a[f.moneda] + Number(f.pagado) }), { ARS: 0, USD: 0 } as Record<"ARS" | "USD", number>);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi etiqueta="Saldo pendiente" valor={formatMonto(saldo.saldo.ARS, "ARS")} detalle={!saldo.saldo.USD.isZero() ? formatMonto(saldo.saldo.USD, "USD") : undefined} />
        <Kpi etiqueta="Vencido" tono={saldo.vencido.ARS.isZero() && saldo.vencido.USD.isZero() ? "ok" : "danger"} valor={formatMonto(saldo.vencido.ARS, "ARS")} detalle={!saldo.vencido.USD.isZero() ? formatMonto(saldo.vencido.USD, "USD") : undefined} />
        <Kpi etiqueta="Cobrado histórico" tono="ok" valor={formatMonto(cobrado.ARS, "ARS")} detalle={cobrado.USD ? formatMonto(cobrado.USD, "USD") : undefined} />
      </div>
      <Seccion
        titulo="Cobros del proyecto"
        acciones={
          <>
            <Link href={`/cobros?tab=pagos&mes=todos&proyecto=${proyecto.id}`} className="btn-ghost btn-sm">
              Ver pagos
            </Link>
            <AbrirDialogo boton="+ Cobro" titulo="Nuevo cobro" className="btn-primary btn-sm">
              <FormAccion action={accionCrearCobro}>
                <input type="hidden" name="proyectoId" value={proyecto.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <CampoSelect nombre="tipo" etiqueta="Tipo" opciones={opciones(TIPO_COBRO)} defecto="DESARROLLO_INICIAL" />
                  <Campo nombre="fechaVencimiento" etiqueta="Vencimiento" tipo="date" defecto={hoy()} requerido />
                  <CampoImporte nombre="monto" etiqueta="Monto" requerido />
                  <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "ARS" }, { valor: "USD", texto: "USD" }]} defecto={proyecto.moneda} />
                </div>
                <Campo nombre="descripcion" etiqueta="Descripción" requerido />
                <div className="flex justify-end">
                  <BotonEnviar>Crear cobro</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
          </>
        }
      >
        {filas.length === 0 ? (
          <Vacio titulo="Sin cobros" texto="Creá el cobro del desarrollo inicial o suscribí el proyecto a un plan." />
        ) : (
          <TablaCobros
            filas={filas}
            cuentas={cuentas}
            hoy={hoy()}
            mostrarProyecto={false}
            acciones={{ pagar: accionRegistrarPago, recibo: accionEmitirRecibo, anular: accionAnularCobro, reabrir: accionReabrirCobro, editar: accionEditarCobro }}
          />
        )}
      </Seccion>
    </div>
  );
}

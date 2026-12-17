import type { Metadata } from "next";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Kpi, Seccion, TablaWrap } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { NavegadorMes } from "@/components/ui/NavegadorMes";
import { aclaracionMes, esPeriodo, formatFecha, formatFechaHora, hoy, nombrePeriodoCap, periodoActual, rangoMes } from "@/lib/fechas";
import { formatMonto, formatNumero } from "@/lib/dinero";
import { calcularLiquidacion, sugerirTransferencias } from "@/modules/finanzas/liquidacion";
import { accionCerrar, accionEliminarMovSocio, accionMovSocio, accionReabrir } from "./acciones";

export const metadata: Metadata = { title: "Socios y reparto" };

export default async function SociosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const actual = periodoActual();
  const periodo = esPeriodo(sp.mes) ? sp.mes! : actual;
  const [liq, socios, cajas] = await Promise.all([
    calcularLiquidacion(periodo),
    prisma.socio.findMany({ orderBy: { numero: "asc" } }),
    prisma.cuenta.findMany({ where: { activa: true }, orderBy: [{ tipo: "asc" }, { nombre: "asc" }] }),
  ]);
  const sugerencias = sugerirTransferencias(liq.filas, liq.caja.saldo);
  const nombreSocio = new Map(socios.map((s) => [s.id, s.nombre]));
  const fechaDefecto = periodo === actual ? hoy() : rangoMes(periodo).hasta;
  const opSocios = socios.map((s) => ({ valor: s.id, texto: s.nombre }));
  const cerradaPor = liq.cierre?.cerradaPorId ? await prisma.user.findUnique({ where: { id: liq.cierre.cerradaPorId }, select: { nombre: true } }) : null;

  return (
    <>
      <Encabezado
        titulo="Socios y reparto mensual"
        subtitulo="Liquidación entre los 3 socios: neto del mes × participación + reintegros de gastos de bolsillo."
        acciones={
          !liq.cerrada ? (
            <>
              <AbrirDialogo boton="+ Retiro / transferencia" titulo="Retiro parcial o transferencia de compensación">
                <FormAccion action={accionMovSocio}>
                  <input type="hidden" name="periodo" value={periodo} />
                  <CampoSelect nombre="tipo" etiqueta="Tipo" opciones={[{ valor: "RETIRO", texto: "Retiro parcial de un socio" }, { valor: "TRANSFERENCIA", texto: "Transferencia de compensación entre socios" }]} defecto="RETIRO" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <CampoSelect nombre="socioId" etiqueta="Socio (quien retira / quien transfiere)" opciones={opSocios} requerido />
                    <CampoSelect nombre="socioDestinoId" etiqueta="Socio que recibe (sólo transferencias)" opciones={opSocios} vacio="—" />
                    <CampoSelect nombre="cuentaId" etiqueta="Sale de (sólo retiros)" opciones={cajas.filter((c) => c.tipo === "CAJA_COMUN").map((c) => ({ valor: c.id, texto: c.nombre }))} />
                    <Campo nombre="fecha" etiqueta="Fecha" tipo="date" defecto={fechaDefecto} requerido />
                    <CampoImporte nombre="monto" etiqueta="Monto" requerido />
                    <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "ARS" }, { valor: "USD", texto: "USD" }]} defecto="ARS" />
                  </div>
                  <CampoArea nombre="notas" etiqueta="Notas" filas={2} />
                  <p className="text-xs text-k-dim">Se imputa a la liquidación de {nombrePeriodoCap(periodo)}.</p>
                  <div className="flex justify-end">
                    <BotonEnviar>Registrar</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
              <BotonConfirmar
                action={accionCerrar}
                campos={{ periodo }}
                titulo={`Cerrar liquidación de ${nombrePeriodoCap(periodo)}`}
                mensaje="Se guarda una foto de los cálculos y se bloquean nuevos pagos, gastos, retiros y transferencias con fecha en ese mes. Se puede reabrir."
                textoConfirmar="Cerrar mes"
                peligro={false}
                className="btn-secondary"
              >
                Cerrar mes
              </BotonConfirmar>
            </>
          ) : (
            <BotonConfirmar action={accionReabrir} campos={{ periodo }} titulo="Reabrir liquidación" mensaje="Se permitirá volver a registrar movimientos en ese mes. Queda auditado." textoConfirmar="Reabrir" className="btn-secondary">
              Reabrir mes
            </BotonConfirmar>
          )
        }
      />
      <NavegadorMes mes={periodo} actual={actual} permitirTodos={false} aclaracion={aclaracionMes(periodo)} />
      {liq.cerrada && (
        <div className="mb-4 rounded-lg border border-k-brand/30 bg-k-brand/10 px-4 py-2 text-sm text-k-mint">
          Liquidación cerrada el {formatFechaHora(liq.cierre?.cerradaAt)} por {cerradaPor?.nombre ?? "—"}.
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Ingresos realizados" tono="ok" valor={formatMonto(liq.ingresos, "ARS")} />
        <Kpi etiqueta="Gastos operativos" tono="warn" valor={formatMonto(liq.gastos, "ARS")} />
        <Kpi etiqueta="Neto distribuible" tono={liq.neto.isNeg() ? "danger" : "ok"} valor={formatMonto(liq.neto, "ARS")} />
        <Kpi etiqueta="Saldo Caja Común (mes)" valor={formatMonto(liq.caja.saldo, "ARS")} detalle={`Entró ${formatMonto(liq.caja.entradas, "ARS")} · salió ${formatMonto(liq.caja.salidas.add(liq.caja.retiros), "ARS")}`} />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        {liq.filas.map((f) => (
          <div key={f.socioId} className="card-pad" style={{ boxShadow: `inset 0 3px 0 ${f.color}` }}>
            <div className="flex items-center justify-between">
              <p className="font-semibold">{f.nombre}</p>
              <span className="badge-mute num">{formatNumero(f.porcentaje, 2)} %</span>
            </div>
            <dl className="mt-3 space-y-1.5 text-sm">
              {[
                ["Participación en el neto", f.participacion, "+"],
                ["Reintegro de gastos de bolsillo", f.reintegros, "+"],
                ["Cobros/ingresos que ya tiene", f.enPoder, "−"],
                ["Retiros del mes", f.retiros, "−"],
                ["Transferencias enviadas", f.transfEnviadas, "+"],
                ["Transferencias recibidas", f.transfRecibidas, "−"],
              ].map(([k, v, s]) => (
                <div key={k as string} className="flex justify-between gap-2">
                  <dt className="text-k-muted">{k as string}</dt>
                  <dd className="num">
                    {s as string} {formatMonto(v as never, "ARS")}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 border-t border-k-border pt-3">
              <p className="text-xs uppercase tracking-wide text-k-dim">{f.saldo.isNeg() ? "Debe transferir" : f.saldo.isZero() ? "Saldado" : "Pendiente a cobrar"}</p>
              <p className={`num text-2xl font-semibold ${f.saldo.isNeg() ? "text-red-300" : f.saldo.isZero() ? "text-k-muted" : "text-k-mint"}`}>{formatMonto(f.saldo.abs(), "ARS")}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Seccion titulo="Transferencias sugeridas para saldar el mes">
          {sugerencias.length === 0 ? (
            <p className="text-sm text-k-muted">No hay saldos pendientes entre socios.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {sugerencias.map((t, i) => (
                <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-k-bg2 px-3 py-2">
                  <span>
                    {t.de} → <b>{t.a}</b>
                  </span>
                  <span className="num font-medium">{formatMonto(t.monto, "ARS")}</span>
                </li>
              ))}
            </ul>
          )}
          {!liq.diferenciaRedondeo.abs().lte(0.05) && (
            <p className="mt-3 text-xs text-amber-300">
              Control: la suma de saldos difiere de la Caja Común en {formatMonto(liq.diferenciaRedondeo, "ARS")}. Revisá retiros que no salieron de la Caja Común.
            </p>
          )}
        </Seccion>
        <Seccion titulo="Retiros y transferencias del mes">
          {liq.movimientos.length === 0 ? (
            <p className="text-sm text-k-muted">Sin movimientos entre socios.</p>
          ) : (
            <TablaWrap>
              <table className="tabla">
                <tbody>
                  {liq.movimientos.map((m) => (
                    <tr key={m.id}>
                      <td className="num whitespace-nowrap">{formatFecha(m.fecha)}</td>
                      <td>
                        {m.tipo === "RETIRO" ? (
                          <>
                            Retiro de <b>{nombreSocio.get(m.socioId)}</b>
                            {m.cuenta && <span className="text-k-dim"> · {m.cuenta.nombre}</span>}
                          </>
                        ) : (
                          <>
                            <b>{nombreSocio.get(m.socioId)}</b> → <b>{nombreSocio.get(m.socioDestinoId ?? "")}</b>
                          </>
                        )}
                        {m.notas && <span className="block text-xs text-k-dim">{m.notas}</span>}
                      </td>
                      <td className="num text-right">
                        {formatMonto(m.monto, m.moneda)}
                        {m.moneda === "USD" && <span className="block text-xs text-k-dim">{formatMonto(m.montoLocal, "ARS")}</span>}
                      </td>
                      <td className="text-right">
                        {!liq.cerrada && (
                          <BotonConfirmar action={accionEliminarMovSocio} campos={{ id: m.id }} titulo="Eliminar" mensaje="¿Eliminar este movimiento entre socios?" textoConfirmar="Eliminar" className="btn-ghost btn-sm">
                            Eliminar
                          </BotonConfirmar>
                        )}
                      </td>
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

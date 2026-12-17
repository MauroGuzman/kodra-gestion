import type { Metadata } from "next";
import { requiereSocio } from "@/lib/auth/sesion";
import { Encabezado, Seccion, TablaWrap } from "@/components/ui/Basicos";
import { GraficoEvolucion } from "@/components/panel/GraficoEvolucion";
import { esPeriodo, moverPeriodo, nombrePeriodoCap, periodoActual } from "@/lib/fechas";
import { formatMonto, formatNumero } from "@/lib/dinero";
import { balanceHistorico, evolucionMensual, periodosEntre, reportesRango } from "@/modules/reportes/servicio";

export const metadata: Metadata = { title: "Reportes" };

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default async function ReportesPage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const actual = periodoActual();
  let hasta = esPeriodo(sp.hasta) ? sp.hasta! : actual;
  let desde = esPeriodo(sp.desde) ? sp.desde! : moverPeriodo(hasta, -11);
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  const periodos = periodosEntre(desde, hasta);
  hasta = periodos[periodos.length - 1];
  const [evo, rango, balance] = await Promise.all([evolucionMensual(periodos), reportesRango(desde, hasta), balanceHistorico(periodos)]);
  const tot = evo.reduce((a, e) => ({ cobrado: a.cobrado.add(e.cobrado), gastos: a.gastos.add(e.gastos), neto: a.neto.add(e.neto) }), { cobrado: evo[0].cobrado.mul(0), gastos: evo[0].cobrado.mul(0), neto: evo[0].cobrado.mul(0) });
  const socios = balance[0]?.filas.map((f) => f.nombre) ?? [];
  const totalTipos = rango.porTipo.reduce((a, t) => a + Number(t.total), 0);

  return (
    <>
      <Encabezado
        titulo="Reportes"
        subtitulo={`${nombrePeriodoCap(desde)} a ${nombrePeriodoCap(hasta)} · montos en pesos (USD valuados al día de pago)`}
        acciones={
          <a href={`/api/reportes/csv?desde=${desde}&hasta=${hasta}`} className="btn-secondary">
            Exportar CSV
          </a>
        }
      />
      <form className="card-pad mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="desde">
            Desde
          </label>
          <input id="desde" type="month" name="desde" defaultValue={desde} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="hasta">
            Hasta
          </label>
          <input id="hasta" type="month" name="hasta" defaultValue={hasta} className="input" />
        </div>
        <button className="btn-secondary">Aplicar</button>
        <span className="text-xs text-k-dim">Máximo 36 meses.</span>
      </form>

      <Seccion titulo="Evolución mensual: cobros vs. gastos" className="mb-5">
        <GraficoEvolucion datos={evo.map((e) => ({ etiqueta: `${MESES_CORTOS[Number(e.periodo.slice(5)) - 1]} ${e.periodo.slice(2, 4)}`, cobrado: Number(e.cobrado), gastos: Number(e.gastos), neto: Number(e.neto) }))} />
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-k-muted">Ver tabla</summary>
          <TablaWrap>
            <table className="tabla mt-2">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th className="text-right">Cobrado</th>
                  <th className="text-right">Otros ingresos</th>
                  <th className="text-right">Gastos</th>
                  <th className="text-right">Neto</th>
                </tr>
              </thead>
              <tbody>
                {evo.map((e) => (
                  <tr key={e.periodo}>
                    <td>{nombrePeriodoCap(e.periodo)}</td>
                    <td className="num text-right">{formatMonto(e.cobrado, "ARS")}</td>
                    <td className="num text-right">{formatMonto(e.otros, "ARS")}</td>
                    <td className="num text-right">{formatMonto(e.gastos, "ARS")}</td>
                    <td className={`num text-right ${e.neto.isNeg() ? "text-red-300" : ""}`}>{formatMonto(e.neto, "ARS")}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td>Total</td>
                  <td className="num text-right">{formatMonto(tot.cobrado, "ARS")}</td>
                  <td />
                  <td className="num text-right">{formatMonto(tot.gastos, "ARS")}</td>
                  <td className="num text-right">{formatMonto(tot.neto, "ARS")}</td>
                </tr>
              </tbody>
            </table>
          </TablaWrap>
        </details>
      </Seccion>

      <div className="mb-5 grid gap-5 xl:grid-cols-2">
        <Seccion titulo="Ingresos por tipo de cobro">
          {rango.porTipo.length === 0 ? (
            <p className="text-sm text-k-muted">Sin ingresos en el período.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {rango.porTipo.map((t) => (
                <li key={t.tipo}>
                  <div className="flex justify-between">
                    <span>{t.tipo}</span>
                    <span className="num">
                      {formatMonto(t.total, "ARS")} <span className="text-xs text-k-dim">({formatNumero((Number(t.total) / totalTipos) * 100, 1)} %)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-k-card2">
                    <div className="h-full rounded-full bg-k-brand" style={{ width: `${(Number(t.total) / totalTipos) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
        <Seccion titulo="Facturación por cliente">
          {rango.porCliente.length === 0 ? (
            <p className="text-sm text-k-muted">Sin ingresos en el período.</p>
          ) : (
            <ul className="divide-y divide-k-border text-sm">
              {rango.porCliente.map((c) => (
                <li key={c.nombre} className="flex justify-between py-2">
                  <span>{c.nombre}</span>
                  <span className="num">{formatMonto(c.total, "ARS")}</span>
                </li>
              ))}
            </ul>
          )}
        </Seccion>
      </div>

      <Seccion titulo="Facturación y margen neto por proyecto" className="mb-5">
        <p className="mb-3 text-xs text-k-dim">Margen = cobrado − gastos imputados al proyecto (movimientos de Finanzas con proyecto asignado).</p>
        <TablaWrap>
          <table className="tabla">
            <thead>
              <tr>
                <th>Proyecto</th>
                <th className="text-right">Cobrado</th>
                <th className="text-right">Gastos</th>
                <th className="text-right">Neto</th>
                <th className="text-right">Margen</th>
              </tr>
            </thead>
            <tbody>
              {rango.margenes.map((m) => (
                <tr key={m.nombre + m.cliente}>
                  <td>
                    {m.nombre}
                    <span className="block text-xs text-k-dim">{m.cliente}</span>
                  </td>
                  <td className="num text-right">{formatMonto(m.cobrado, "ARS")}</td>
                  <td className="num text-right">{formatMonto(m.gastos, "ARS")}</td>
                  <td className={`num text-right ${m.neto.isNeg() ? "text-red-300" : ""}`}>{formatMonto(m.neto, "ARS")}</td>
                  <td className="num text-right">{m.margen ? `${formatNumero(m.margen, 1)} %` : "—"}</td>
                </tr>
              ))}
              {rango.margenes.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-k-dim">
                    Sin datos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TablaWrap>
      </Seccion>

      <Seccion titulo="Balance histórico de los socios">
        <p className="mb-3 text-xs text-k-dim">Participación y saldo final de cada mes (positivo: a cobrar; negativo: debía transferir).</p>
        <TablaWrap>
          <table className="tabla">
            <thead>
              <tr>
                <th>Mes</th>
                <th className="text-right">Neto</th>
                {socios.map((s) => (
                  <th key={s} className="text-right">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {balance.map((b) => (
                <tr key={b.periodo}>
                  <td>{nombrePeriodoCap(b.periodo)}</td>
                  <td className="num text-right">{formatMonto(b.neto, "ARS")}</td>
                  {b.filas.map((f) => (
                    <td key={f.nombre} className="num text-right">
                      {formatMonto(f.participacion, "ARS")}
                      <span className={`block text-xs ${f.saldo.isNeg() ? "text-red-300" : "text-k-dim"}`}>saldo {formatMonto(f.saldo, "ARS")}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TablaWrap>
      </Seccion>
    </>
  );
}

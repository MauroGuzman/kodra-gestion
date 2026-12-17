import type { Metadata } from "next";
import Link from "next/link";
import type { MedioPago, TipoMovimiento } from "@prisma/client";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Kpi, Seccion, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { NavegadorMes } from "@/components/ui/NavegadorMes";
import { WidgetCotizacion } from "@/components/panel/WidgetCotizacion";
import { aclaracionMes, esPeriodo, formatFecha, hoy, periodoActual } from "@/lib/fechas";
import { formatMonto, formatNumero } from "@/lib/dinero";
import { MEDIO_PAGO, opciones } from "@/lib/etiquetas";
import { lineasFinanzas, resumenMes, type FiltrosFinanzas, type Linea } from "@/modules/finanzas/servicio";
import { opcionesFinanzas } from "@/modules/finanzas/opciones";
import { accionCancelarRecurrencia, accionRealizar, accionRecurrencia, borrarMovimiento, guardarMovimiento } from "./acciones";

export const metadata: Metadata = { title: "Finanzas" };

type Op = { valor: string; texto: string };

function CamposMovimiento({ op, tipo, m }: { op: { categorias: Op[]; cuentas: Op[]; proyectos: Op[] }; tipo: TipoMovimiento; m?: Linea & { categoriaId?: string } }) {
  return (
    <>
      <input type="hidden" name="tipo" value={tipo} />
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo nombre="descripcion" etiqueta="Descripción" defecto={m?.descripcion} requerido className="sm:col-span-2" placeholder={tipo === "SALIDA" ? "Claude Team, VPS Hetzner, dominio…" : "Ingreso extraordinario…"} />
        <CampoImporte nombre="monto" etiqueta="Monto" defecto={m ? formatNumero(m.monto) : undefined} requerido />
        <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "ARS" }, { valor: "USD", texto: "USD" }]} defecto={m?.moneda ?? "ARS"} />
        <CampoSelect nombre="estado" etiqueta="Estado" opciones={[{ valor: "REALIZADO", texto: tipo === "SALIDA" ? "Pagado (realizado)" : "Cobrado (realizado)" }, { valor: "FUTURO", texto: "Futuro / programado" }]} defecto={m ? (m.estado === "REALIZADO" ? "REALIZADO" : "FUTURO") : "REALIZADO"} />
        <Campo nombre="fecha" etiqueta="Fecha" tipo="date" defecto={m?.fecha ?? hoy()} requerido />
        <CampoSelect nombre="categoriaId" etiqueta="Categoría" opciones={op.categorias} defecto={m?.categoria?.id} vacio="Elegí…" requerido />
        <CampoSelect nombre="cuentaId" etiqueta={tipo === "SALIDA" ? "¿Quién lo pagó?" : "¿Dónde ingresó?"} opciones={op.cuentas} defecto={m?.cuenta?.id} requerido ayuda={tipo === "SALIDA" ? "Si lo pagó un socio de su bolsillo, se le reintegra en la liquidación." : undefined} />
        <CampoSelect nombre="medio" etiqueta="Medio" opciones={opciones(MEDIO_PAGO)} defecto={m?.medio ?? ""} vacio="—" />
        <CampoSelect nombre="proyectoId" etiqueta="Proyecto (opcional)" opciones={op.proyectos} defecto={m?.proyecto?.id ?? ""} vacio="Estudio (sin proyecto)" />
        <Campo nombre="centroCosto" etiqueta="Centro de costo" defecto={m?.centroCosto} placeholder="Operación, Comercial, I+D…" />
      </div>
      <CampoArea nombre="notas" etiqueta="Notas" defecto={m?.notas} filas={2} />
    </>
  );
}

function ClaseEstado({ l }: { l: Linea }) {
  if (l.estado === "REALIZADO") return <span className="badge-ok">{l.tipo === "ENTRADA" ? "Cobrada" : "Pagada"}</span>;
  if (l.estado === "ATRASADO") return <span className="badge-danger">Atrasada</span>;
  return <span className="badge-info">Futura</span>;
}

function ListaLineas({ lineas, op }: { lineas: Linea[]; op: { categorias: Op[]; cuentas: Op[]; proyectos: Op[] } }) {
  if (lineas.length === 0) return <p className="text-sm text-k-muted">Sin movimientos.</p>;
  return (
    <ul className="divide-y divide-k-border">
      {lineas.map((l) => (
        <li key={`${l.origen}-${l.id}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">{l.descripcion}</span>
              <ClaseEstado l={l} />
              {l.soloLectura && <span className="badge-mute" title="Sincronizado desde Cobros (sólo lectura)">{l.origen === "PAGO_CLIENTE" ? "Pago de cliente" : "Cobro pendiente"}</span>}
              {l.recurrenciaId && <span className="badge-mute">Recurrente</span>}
            </div>
            <p className="text-xs text-k-dim">
              {formatFecha(l.fecha)}
              {l.categoria && (
                <>
                  {" · "}
                  <span style={{ color: l.categoria.color }}>{l.categoria.nombre}</span>
                </>
              )}
              {l.proyecto && (
                <>
                  {" · "}
                  <Link className="hover:text-k-mint" href={`/proyectos/${l.proyecto.id}`}>
                    {l.proyecto.nombre}
                  </Link>
                </>
              )}
              {l.cuenta && ` · ${l.cuenta.nombre}`}
              {l.medio && ` · ${MEDIO_PAGO[l.medio as MedioPago]}`}
              {l.centroCosto && ` · CC: ${l.centroCosto}`}
            </p>
          </div>
          <div className="text-right">
            <p className="num font-medium">{formatMonto(l.monto, l.moneda)}</p>
            {l.moneda === "USD" && (
              <p className="num text-xs text-k-dim">
                {l.cotizacion ? `× ${formatNumero(l.cotizacion)} = ${formatMonto(l.montoLocal, "ARS")}` : "sin cotización"}
                {l.estado !== "REALIZADO" && " (cotización de hoy)"}
              </p>
            )}
            {!l.soloLectura && (
              <div className="mt-1 flex justify-end gap-1">
                {l.estado !== "REALIZADO" && (
                  <AbrirDialogo boton="Realizar" titulo="Convertir a realizado" className="btn-primary btn-sm">
                    <FormAccion action={accionRealizar}>
                      <input type="hidden" name="id" value={l.id} />
                      <Campo nombre="fecha" etiqueta="Fecha efectiva" tipo="date" defecto={hoy()} requerido />
                      <CampoImporte nombre="monto" etiqueta={`Monto final (${l.moneda})`} defecto={formatNumero(l.monto)} />
                      <p className="text-xs text-k-dim">Si es en USD se fija la cotización de la fecha efectiva.</p>
                      <div className="flex justify-end">
                        <BotonEnviar>Marcar realizado</BotonEnviar>
                      </div>
                    </FormAccion>
                  </AbrirDialogo>
                )}
                <AbrirDialogo boton="Editar" titulo="Editar movimiento" className="btn-ghost btn-sm" ancho="max-w-2xl">
                  <FormAccion action={guardarMovimiento}>
                    <CamposMovimiento op={op} tipo={l.tipo} m={l} />
                    <div className="flex justify-end">
                      <BotonEnviar>Guardar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
                <BotonConfirmar action={borrarMovimiento} campos={{ id: l.id }} titulo="Eliminar movimiento" mensaje={`¿Eliminar "${l.descripcion}"? Queda registrado en la auditoría.`} textoConfirmar="Eliminar" className="btn-ghost btn-sm">
                  Eliminar
                </BotonConfirmar>
                {l.recurrenciaId && l.estado !== "REALIZADO" && (
                  <BotonConfirmar action={accionCancelarRecurrencia} campos={{ id: l.recurrenciaId }} titulo="Cancelar recurrencia" mensaje="Se eliminan todos los períodos futuros pendientes de esta recurrencia (los realizados se conservan)." textoConfirmar="Cancelar recurrencia" className="btn-ghost btn-sm">
                    Cancelar serie
                  </BotonConfirmar>
                )}
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function FinanzasPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requiereSocio();
  const sp = await searchParams;
  const actual = periodoActual();
  const mes = sp.mes === "todos" ? "todos" : esPeriodo(sp.mes) ? sp.mes! : actual;
  const filtros: FiltrosFinanzas = {
    periodo: mes === "todos" ? null : mes,
    categoriaId: sp.categoria || undefined,
    proyectoId: sp.proyecto || undefined,
    cuentaId: sp.cuenta || undefined,
    socioId: sp.socio || undefined,
    medio: (sp.medio as MedioPago) || undefined,
    estado: (sp.estado as FiltrosFinanzas["estado"]) || undefined,
  };
  const hayFiltros = !!(filtros.categoriaId || filtros.proyectoId || filtros.cuentaId || filtros.socioId || filtros.medio || filtros.estado);
  const [op, resumen, lineas, cats] = await Promise.all([
    opcionesFinanzas(),
    mes === "todos" ? null : resumenMes(mes),
    lineasFinanzas(filtros),
    prisma.categoriaFinanciera.findMany(),
  ]);
  const entradas = lineas.filter((l) => l.tipo === "ENTRADA");
  const salidas = lineas.filter((l) => l.tipo === "SALIDA");
  const opBase = { categorias: op.categorias, cuentas: op.cuentas, proyectos: op.proyectos };
  void cats;

  return (
    <>
      <Encabezado
        titulo="Finanzas del estudio"
        subtitulo="Cobros de clientes (sincronizados), gastos operativos y resultado neto del mes."
        acciones={
          <>
            <WidgetCotizacion />
            <AbrirDialogo boton="+ Gasto recurrente" titulo="Gasto fijo mensual recurrente" className="btn-secondary" ancho="max-w-2xl">
              <FormAccion action={accionRecurrencia}>
                <p className="text-sm text-k-muted">Genera los períodos futuros pendientes (servidores, plan de Claude, herramientas…). Cada mes los marcás como realizados.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo nombre="descripcion" etiqueta="Descripción" requerido className="sm:col-span-2" placeholder="Claude Team (3 puestos)" />
                  <CampoImporte nombre="monto" etiqueta="Monto mensual" requerido />
                  <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "USD", texto: "USD" }, { valor: "ARS", texto: "ARS" }]} defecto="USD" />
                  <CampoSelect nombre="categoriaId" etiqueta="Categoría" opciones={op.categorias} vacio="Elegí…" requerido />
                  <CampoSelect nombre="cuentaId" etiqueta="¿Quién lo paga?" opciones={op.cuentas} requerido />
                  <CampoSelect nombre="medio" etiqueta="Medio" opciones={opciones(MEDIO_PAGO)} vacio="—" />
                  <CampoSelect nombre="proyectoId" etiqueta="Proyecto (opcional)" opciones={op.proyectos} vacio="Estudio" />
                  <Campo nombre="diaMes" etiqueta="Día del mes" tipo="number" min={1} max={31} defecto={1} requerido />
                  <Campo nombre="desde" etiqueta="Desde" tipo="date" defecto={hoy()} requerido />
                  <Campo nombre="meses" etiqueta="Cantidad de meses (N)" tipo="number" min={1} max={60} defecto={12} requerido />
                </div>
                <div className="flex justify-end">
                  <BotonEnviar>Programar</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
            <AbrirDialogo boton="+ Gasto" titulo="Nuevo gasto" ancho="max-w-2xl">
              <FormAccion action={guardarMovimiento}>
                <CamposMovimiento op={opBase} tipo="SALIDA" />
                <div className="flex justify-end">
                  <BotonEnviar>Registrar gasto</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
            <AbrirDialogo boton="+ Ingreso" titulo="Nuevo ingreso (no vinculado a cobros)" className="btn-secondary" ancho="max-w-2xl">
              <FormAccion action={guardarMovimiento}>
                <p className="text-xs text-k-dim">Los pagos de clientes se registran en Cobros y aparecen acá automáticamente.</p>
                <CamposMovimiento op={opBase} tipo="ENTRADA" />
                <div className="flex justify-end">
                  <BotonEnviar>Registrar ingreso</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
          </>
        }
      />
      <NavegadorMes mes={mes} actual={actual} aclaracion={`${aclaracionMes(mes === "todos" ? actual : mes)} Montos consolidados en pesos: realizados a la cotización del día de pago, futuros a la cotización vigente.`} />

      {resumen && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi etiqueta="Cobrado en el mes" tono="ok" valor={formatMonto(resumen.cobradoClientes, "ARS")} detalle={!resumen.otrasEntradas.isZero() ? `+ ${formatMonto(resumen.otrasEntradas, "ARS")} otros ingresos` : "Pagos de clientes acreditados"} />
            <Kpi etiqueta="Gastos operativos" tono="warn" valor={formatMonto(resumen.gastos, "ARS")} detalle={!resumen.salidasFuturas.isZero() ? `${formatMonto(resumen.salidasFuturas, "ARS")} programados` : "Realizados en el mes"} />
            <Kpi etiqueta="Resultado neto real" tono={resumen.netoReal.isNeg() ? "danger" : "ok"} valor={formatMonto(resumen.netoReal, "ARS")} detalle="Disponible para reparto" href={`/socios?mes=${mes}`} />
            <Kpi etiqueta="Resultado proyectado" valor={formatMonto(resumen.netoProyectado, "ARS")} detalle={`Con ${formatMonto(resumen.entradasFuturas, "ARS")} por cobrar y ${formatMonto(resumen.salidasFuturas, "ARS")} por pagar`} />
          </div>
          <div className="mb-5 grid gap-5 lg:grid-cols-2">
            <Seccion titulo="Cobrado por proyecto">
              {resumen.porProyecto.size === 0 ? (
                <p className="text-sm text-k-muted">Sin movimientos por proyecto.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {[...resumen.porProyecto.entries()]
                    .sort((a, b) => b[1].cobrado.cmp(a[1].cobrado))
                    .map(([id, p]) => (
                      <li key={id} className="flex items-center justify-between gap-2">
                        <Link href={`/proyectos/${id}?s=cobros`} className="truncate hover:text-k-mint">
                          {p.nombre}
                        </Link>
                        <span className="num">
                          {formatMonto(p.cobrado, "ARS")}
                          {!p.gastos.isZero() && <span className="text-xs text-amber-300"> − {formatMonto(p.gastos, "ARS")}</span>}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </Seccion>
            <Seccion titulo="Gastos por categoría">
              {resumen.porCategoria.size === 0 ? (
                <p className="text-sm text-k-muted">Sin gastos realizados.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {[...resumen.porCategoria.values()]
                    .sort((a, b) => b.total.cmp(a.total))
                    .map((c) => (
                      <li key={c.nombre}>
                        <div className="flex justify-between">
                          <span>{c.nombre}</span>
                          <span className="num">{formatMonto(c.total, "ARS")}</span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-k-card2">
                          <div className="h-full rounded-full" style={{ width: `${resumen.gastos.isZero() ? 0 : Number(c.total.div(resumen.gastos).mul(100).toFixed(1))}%`, background: c.color }} />
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </Seccion>
          </div>
        </>
      )}

      <form className="card-pad mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <input type="hidden" name="mes" value={mes} />
        <select name="categoria" defaultValue={sp.categoria ?? ""} className="input" aria-label="Categoría">
          <option value="">Todas las categorías</option>
          {op.categorias.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <select name="proyecto" defaultValue={sp.proyecto ?? ""} className="input" aria-label="Proyecto">
          <option value="">Todos los proyectos</option>
          {op.proyectos.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <select name="cuenta" defaultValue={sp.cuenta ?? ""} className="input" aria-label="Cuenta">
          <option value="">Todas las cuentas</option>
          {op.cuentas.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <select name="socio" defaultValue={sp.socio ?? ""} className="input" aria-label="Socio pagador o receptor">
          <option value="">Cualquier socio</option>
          {op.socios.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <select name="medio" defaultValue={sp.medio ?? ""} className="input" aria-label="Medio">
          <option value="">Todos los medios</option>
          {opciones(MEDIO_PAGO).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select name="estado" defaultValue={sp.estado ?? ""} className="input" aria-label="Estado">
            <option value="">Todo estado</option>
            <option value="REALIZADO">Realizado</option>
            <option value="FUTURO">Futuro</option>
            <option value="ATRASADO">Atrasado</option>
          </select>
          <button className="btn-secondary">Filtrar</button>
        </div>
        {hayFiltros && (
          <Link href={`/finanzas?mes=${mes}`} className="link text-xs sm:col-span-3 lg:col-span-6">
            Quitar filtros
          </Link>
        )}
      </form>

      <div className="grid gap-5 xl:grid-cols-2">
        <Seccion titulo={`Entradas (${entradas.length})`}>
          {entradas.length === 0 ? <Vacio titulo="Sin entradas" /> : <ListaLineas lineas={entradas} op={opBase} />}
        </Seccion>
        <Seccion titulo={`Salidas (${salidas.length})`}>
          {salidas.length === 0 ? <Vacio titulo="Sin salidas" /> : <ListaLineas lineas={salidas} op={opBase} />}
        </Seccion>
      </div>
    </>
  );
}

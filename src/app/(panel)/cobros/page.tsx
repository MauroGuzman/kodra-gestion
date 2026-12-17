import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Kpi, TablaWrap, Tabs, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoImporte, CampoSelect, FormAccion } from "@/components/ui/Form";
import { NavegadorMes } from "@/components/ui/NavegadorMes";
import { aDate, aclaracionMes, esPeriodo, filtroMes, formatFecha, hoy, periodoActual } from "@/lib/fechas";
import { D, dec, formatMonto, totalesPorMoneda } from "@/lib/dinero";
import { MEDIO_PAGO, TIPO_COBRO, opciones } from "@/lib/etiquetas";
import { filasCobros, opcionesCuentas, opcionesProyectosActivos } from "@/modules/cobros/consultas";
import { numeroDocumento } from "@/modules/cobros/pdf";
import { WidgetCotizacion } from "@/components/panel/WidgetCotizacion";
import { TablaCobros } from "./TablaCobros";
import {
  accionAnularCobro,
  accionAnularPago,
  accionCrearCobro,
  accionEditarCobro,
  accionEmitirRecibo,
  accionReabrirCobro,
  accionRegistrarPago,
} from "./acciones";

export const metadata: Metadata = { title: "Cobros" };

const TABS = ["pendientes", "vencidos", "pagados", "anulados", "pagos"] as const;
type Tab = (typeof TABS)[number];

export default async function CobrosPage({ searchParams }: { searchParams: Promise<{ tab?: string; mes?: string; proyecto?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "pendientes";
  const actual = periodoActual();
  const mes = sp.mes === "todos" ? "todos" : esPeriodo(sp.mes) ? sp.mes! : actual;
  const h = aDate(hoy());
  const fMes = mes === "todos" ? undefined : filtroMes(mes);
  const fProy = sp.proyecto ? { proyectoId: sp.proyecto } : {};

  const whereTab: Record<Exclude<Tab, "pagos">, Prisma.CobroWhereInput> = {
    pendientes: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { gte: h, ...(fMes ?? {}) }, ...fProy },
    vencidos: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { lt: h, ...(fMes ?? {}) }, ...fProy },
    pagados: { estado: "PAGADO", ...(fMes ? { fechaVencimiento: fMes } : {}), ...fProy },
    anulados: { estado: "ANULADO", ...(fMes ? { fechaVencimiento: fMes } : {}), ...fProy },
  };
  // Los "vencidos" son vencidos a hoy: el filtro de mes se aplica sobre su vencimiento.
  if (fMes) whereTab.vencidos.fechaVencimiento = { lt: h, gte: fMes.gte, ...(fMes.lt < h ? { lt: fMes.lt } : {}) };
  if (fMes) whereTab.pendientes.fechaVencimiento = { gte: fMes.gte > h ? fMes.gte : h, lt: fMes.lt };

  const wherePagos: Prisma.PagoWhereInput = { ...(fMes ? { fecha: fMes } : {}), ...(sp.proyecto ? { items: { some: { cobro: { proyectoId: sp.proyecto } } } } : {}) };
  const [conteos, nPagos, cuentas, proyectos] = await Promise.all([
    Promise.all((["pendientes", "vencidos", "pagados", "anulados"] as const).map((t) => prisma.cobro.count({ where: whereTab[t] }))),
    prisma.pago.count({ where: { ...wherePagos, anulado: false } }),
    opcionesCuentas(),
    opcionesProyectosActivos(),
  ]);
  const href = (t: Tab) => `/cobros?${new URLSearchParams({ tab: t, mes, ...(sp.proyecto ? { proyecto: sp.proyecto } : {}) })}`;

  let contenido: React.ReactNode;
  let resumen: React.ReactNode = null;
  if (tab === "pagos") {
    const pagos = await prisma.pago.findMany({
      where: wherePagos,
      orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
      include: { cuenta: true, documentos: true, items: { include: { cobro: { include: { proyecto: { include: { cliente: true } } } } } } },
      take: 500,
    });
    const validos = pagos.filter((p) => !p.anulado);
    const items = validos.flatMap((p) => p.items);
    const totMon = totalesPorMoneda(items, (i) => i.monto, (i) => i.moneda);
    const totLocal = items.reduce((a, i) => a.add(dec(i.montoLocal)), new D(0));
    const porProyecto = new Map<string, { nombre: string; cliente: string; total: InstanceType<typeof D> }>();
    const porCliente = new Map<string, { nombre: string; total: InstanceType<typeof D> }>();
    for (const i of items) {
      const p = i.cobro.proyecto;
      const ep = porProyecto.get(p.id) ?? { nombre: p.nombre, cliente: p.cliente.nombre, total: new D(0) };
      ep.total = ep.total.add(dec(i.montoLocal));
      porProyecto.set(p.id, ep);
      const ec = porCliente.get(p.clienteId) ?? { nombre: p.cliente.nombre, total: new D(0) };
      ec.total = ec.total.add(dec(i.montoLocal));
      porCliente.set(p.clienteId, ec);
    }
    resumen = (
      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        <Kpi
          etiqueta={mes === "todos" ? "Total recibido (todos los meses)" : "Total consolidado del mes"}
          tono="ok"
          valor={formatMonto(totLocal, "ARS")}
          detalle={
            <>
              {!totMon.ARS.isZero() && <span className="block">{formatMonto(totMon.ARS, "ARS")} en pesos</span>}
              {!totMon.USD.isZero() && <span className="block">{formatMonto(totMon.USD, "USD")} en dólares (valuados al día de pago)</span>}
              <span className="block">{validos.length} pago(s)</span>
            </>
          }
        />
        <div className="card-pad">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-k-dim">Por proyecto</p>
          <ul className="space-y-1 text-sm">
            {[...porProyecto.values()].sort((a, b) => b.total.cmp(a.total)).map((p) => (
              <li key={p.nombre + p.cliente} className="flex justify-between gap-2">
                <span className="truncate">{p.nombre}</span>
                <span className="num">{formatMonto(p.total, "ARS")}</span>
              </li>
            ))}
            {porProyecto.size === 0 && <li className="text-k-dim">Sin pagos</li>}
          </ul>
        </div>
        <div className="card-pad">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-k-dim">Por cliente</p>
          <ul className="space-y-1 text-sm">
            {[...porCliente.values()].sort((a, b) => b.total.cmp(a.total)).map((c) => (
              <li key={c.nombre} className="flex justify-between gap-2">
                <span className="truncate">{c.nombre}</span>
                <span className="num">{formatMonto(c.total, "ARS")}</span>
              </li>
            ))}
            {porCliente.size === 0 && <li className="text-k-dim">Sin pagos</li>}
          </ul>
        </div>
      </div>
    );
    contenido =
      pagos.length === 0 ? (
        <Vacio titulo="No hay pagos en este período" />
      ) : (
        <div className="card">
          <TablaWrap>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Acreditación</th>
                  <th>Detalle</th>
                  <th className="hidden md:table-cell">Medio / cuenta</th>
                  <th className="text-right">Importe</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => {
                  const comp = p.documentos.find((d) => d.tipo === "COMPROBANTE_PAGO");
                  return (
                    <tr key={p.id} className={p.anulado ? "opacity-50" : ""}>
                      <td className="num whitespace-nowrap">
                        {formatFecha(p.fecha)}
                        {comp && <span className="block text-xs text-k-dim">N° {numeroDocumento(comp.numero)}</span>}
                      </td>
                      <td className="min-w-[220px]">
                        {p.items.map((i) => (
                          <span key={i.id} className="block text-sm">
                            {i.cobro.descripcion} <span className="text-xs text-k-dim">· {i.cobro.proyecto.nombre}</span>
                          </span>
                        ))}
                        {p.anulado && <span className="badge-danger mt-1">Anulado</span>}
                      </td>
                      <td className="hidden text-k-muted md:table-cell">
                        {MEDIO_PAGO[p.medio]} · {p.cuenta.nombre}
                      </td>
                      <td className="num whitespace-nowrap text-right">
                        {p.items.map((i) => (
                          <span key={i.id} className="block">
                            {formatMonto(i.monto, i.moneda)}
                            {i.moneda === "USD" && (
                              <span className="block text-xs text-k-dim">
                                × {i.cotizacion?.toFixed(2)} = {formatMonto(i.montoLocal, "ARS")}
                              </span>
                            )}
                          </span>
                        ))}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {comp && (
                            <a className="btn-secondary btn-sm" href={`/api/documentos/${comp.id}/pdf`} target="_blank" rel="noopener">
                              PDF
                            </a>
                          )}
                          {!p.anulado && (
                            <BotonConfirmar action={accionAnularPago} campos={{ id: p.id }} titulo="Anular pago" mensaje="Los cobros asociados vuelven a quedar pendientes. Queda registrado en la bitácora." conMotivo="Motivo" textoConfirmar="Anular pago" className="btn-ghost btn-sm">
                              Anular
                            </BotonConfirmar>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TablaWrap>
        </div>
      );
  } else {
    const filas = await filasCobros(whereTab[tab], tab === "pagados" || tab === "anulados" ? { fechaVencimiento: "desc" } : { fechaVencimiento: "asc" });
    const tot = totalesPorMoneda(filas, (f) => (tab === "pagados" ? f.monto : f.estado === "ANULADO" ? f.monto : f.saldo), (f) => f.moneda);
    resumen = (
      <p className="mb-3 text-sm text-k-muted">
        {filas.length} cobro(s) ·{" "}
        <span className="num text-k-text">
          {formatMonto(tot.ARS, "ARS")}
          {!tot.USD.isZero() && ` + ${formatMonto(tot.USD, "USD")}`}
        </span>{" "}
        {tab === "pagados" ? "cobrados" : tab === "anulados" ? "anulados" : "de saldo"}
      </p>
    );
    contenido =
      filas.length === 0 ? (
        <Vacio titulo="No hay cobros en esta vista" texto={mes !== "todos" ? "Probá con otro mes o con 'Todos los meses'." : undefined} />
      ) : (
        <TablaCobros
          filas={filas}
          cuentas={cuentas}
          hoy={hoy()}
          acciones={{ pagar: accionRegistrarPago, recibo: accionEmitirRecibo, anular: accionAnularCobro, reabrir: accionReabrirCobro, editar: accionEditarCobro }}
        />
      );
  }

  return (
    <>
      <Encabezado
        titulo="Cobros y pagos"
        subtitulo="Lo que los clientes deben (cobros) y el dinero que efectivamente ingresó (pagos)."
        acciones={
          <>
            <WidgetCotizacion />
            <AbrirDialogo boton="+ Nuevo cobro" titulo="Nuevo cobro" ancho="max-w-xl">
              <FormAccion action={accionCrearCobro}>
                <CampoSelect nombre="proyectoId" etiqueta="Proyecto" opciones={proyectos} defecto={sp.proyecto} vacio="Elegí un proyecto…" requerido />
                <div className="grid gap-3 sm:grid-cols-2">
                  <CampoSelect nombre="tipo" etiqueta="Tipo" opciones={opciones(TIPO_COBRO)} defecto="DESARROLLO_INICIAL" />
                  <Campo nombre="fechaVencimiento" etiqueta="Vencimiento" tipo="date" defecto={hoy()} requerido />
                  <CampoImporte nombre="monto" etiqueta="Monto" requerido />
                  <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "Pesos (ARS)" }, { valor: "USD", texto: "Dólares (USD)" }]} defecto="ARS" />
                </div>
                <Campo nombre="descripcion" etiqueta="Descripción" requerido placeholder="Ej: Anticipo 50 % desarrollo" />
                <div className="flex justify-end">
                  <BotonEnviar>Crear cobro</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
          </>
        }
      />
      <NavegadorMes
        mes={mes}
        actual={actual}
        aclaracion={`${aclaracionMes(mes === "todos" ? actual : mes)} Cobros filtrados por fecha de vencimiento; pagos por fecha de acreditación.`}
      />
      {sp.proyecto && (
        <p className="mb-3 text-sm text-k-muted">
          Filtrando por proyecto ·{" "}
          <Link className="link" href={`/cobros?${new URLSearchParams({ tab, mes })}`}>
            quitar filtro
          </Link>
        </p>
      )}
      <Tabs
        activo={tab}
        items={[
          { valor: "pendientes", texto: "Pendientes", href: href("pendientes"), cantidad: conteos[0] },
          { valor: "vencidos", texto: "Vencidos", href: href("vencidos"), cantidad: conteos[1] },
          { valor: "pagados", texto: "Pagados", href: href("pagados"), cantidad: conteos[2] },
          { valor: "anulados", texto: "Anulados", href: href("anulados"), cantidad: conteos[3] },
          { valor: "pagos", texto: "Pagos recibidos", href: href("pagos"), cantidad: nPagos },
        ]}
      />
      {resumen}
      {contenido}
      {tab === "pagos" && mes !== "todos" && <p className="mt-3 text-xs text-k-dim">{aclaracionMes(mes)}</p>}
    </>
  );
}


import type { Metadata } from "next";
import Link from "next/link";
import { requierePanel } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { Encabezado, Kpi, Seccion, Semaforo } from "@/components/ui/Basicos";
import { WidgetCotizacion } from "@/components/panel/WidgetCotizacion";
import { aDate, aclaracionMes, formatFecha, formatFechaHora, formatFechaLarga, hoy, lunesDe, nombrePeriodoCap, periodoActual, sumarDias } from "@/lib/fechas";
import { D, dec, formatMonto, totalesPorMoneda } from "@/lib/dinero";
import { ESTADO_PROYECTO, claseEstadoProyecto } from "@/lib/etiquetas";
import { resumenMes } from "@/modules/finanzas/servicio";
import { calcularLiquidacion } from "@/modules/finanzas/liquidacion";
import { costosSinCargar, renovacionesProximas } from "@/modules/servicios/servicio";
import { filasCobros, opcionesCuentas } from "@/modules/cobros/consultas";
import { valorCotizacion } from "@/modules/cotizacion/servicio";
import { TablaCobros } from "./cobros/TablaCobros";
import { accionAnularCobro, accionEditarCobro, accionEmitirRecibo, accionReabrirCobro, accionRegistrarPago } from "./cobros/acciones";

export const metadata: Metadata = { title: "Inicio" };

function Bandeja({ titulo, cantidad, href, children, tono = "normal" }: { titulo: string; cantidad: number; href?: string; children: React.ReactNode; tono?: "normal" | "danger" | "warn" }) {
  return (
    <Seccion
      titulo={
        <span className="flex items-center gap-2">
          {titulo}
          <span className={`num ${cantidad === 0 ? "badge-mute" : tono === "danger" ? "badge-danger" : tono === "warn" ? "badge-warn" : "badge-info"}`}>{cantidad}</span>
        </span>
      }
      acciones={
        href ? (
          <Link href={href} className="btn-ghost btn-sm">
            Ver todo
          </Link>
        ) : undefined
      }
    >
      {cantidad === 0 ? <p className="text-sm text-k-dim">Nada pendiente. ✓</p> : children}
    </Seccion>
  );
}

async function InicioColaborador({ userId, nombre }: { userId: string; nombre: string }) {
  const lunes = lunesDe(hoy());
  const [proyectos, tareas, caidos] = await Promise.all([
    prisma.proyecto.findMany({ where: { colaboradores: { some: { userId } }, estado: { not: "CERRADO" } }, include: { cliente: { select: { nombre: true } } }, orderBy: { nombre: "asc" } }),
    prisma.tarea.findMany({ where: { responsableId: userId, fechaDesde: { lte: aDate(sumarDias(lunes, 6)) }, fechaHasta: { gte: aDate(lunes) } }, include: { proyecto: { select: { nombre: true } } }, orderBy: { fechaDesde: "asc" } }),
    prisma.monitor.findMany({ where: { estado: "CAIDO", pausado: false, proyecto: { colaboradores: { some: { userId } } } }, include: { proyecto: { select: { id: true, nombre: true } } } }),
  ]);
  return (
    <>
      <Encabezado titulo={`Hola, ${nombre.split(" ")[0]}`} subtitulo={formatFechaLarga(hoy())} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Seccion titulo="Mis proyectos">
          <ul className="divide-y divide-k-border">
            {proyectos.map((p) => (
              <li key={p.id}>
                <Link href={`/proyectos/${p.id}`} className="flex items-center justify-between gap-2 py-2.5 hover:text-k-mint">
                  <span>
                    {p.nombre} <span className="text-xs text-k-dim">· {p.cliente.nombre}</span>
                  </span>
                  <span className={claseEstadoProyecto(p.estado)}>{ESTADO_PROYECTO[p.estado]}</span>
                </Link>
              </li>
            ))}
            {proyectos.length === 0 && <li className="py-2 text-sm text-k-dim">No tenés proyectos asignados.</li>}
          </ul>
        </Seccion>
        <Seccion titulo="Mis tareas de esta semana" acciones={<Link href="/tareas" className="btn-ghost btn-sm">Agenda</Link>}>
          <ul className="space-y-2 text-sm">
            {tareas.map((t) => (
              <li key={t.id} className={t.completada ? "text-k-dim line-through" : ""}>
                {t.titulo} <span className="text-xs text-k-dim">· {t.proyecto?.nombre ?? "Interno Kodra"} · {dec(t.horasDiarias).toString()} h/día</span>
              </li>
            ))}
            {tareas.length === 0 && <li className="text-k-dim">Sin tareas asignadas esta semana.</li>}
          </ul>
        </Seccion>
        {caidos.length > 0 && (
          <Seccion titulo="Sitios caídos" className="border-k-danger/40">
            {caidos.map((m) => (
              <Link key={m.id} href={`/proyectos/${m.proyecto.id}?s=monitoreo`} className="flex items-center gap-2 text-sm text-red-300">
                <Semaforo color="rojo" /> {m.proyecto.nombre} · {m.nombre}
              </Link>
            ))}
          </Seccion>
        )}
      </div>
    </>
  );
}

export default async function InicioPage() {
  const s = await requierePanel();
  if (s.usuario.rol !== "SOCIO") return <InicioColaborador userId={s.usuario.id} nombre={s.usuario.nombre} />;

  const periodo = periodoActual();
  const h = hoy();
  const alertas = await getConfig("alertas");
  const limitePorVencer = sumarDias(h, alertas.diasPorVencer);
  const [resumen, liq, abiertos, subs, cobrosBandeja, cuentas, presupuestos, solicitudes, renovaciones, caidos, costos, proyectosPorEstado, cot] = await Promise.all([
    resumenMes(periodo),
    calcularLiquidacion(periodo),
    prisma.cobro.findMany({ where: { estado: { in: ["PENDIENTE", "PARCIAL"] } }, select: { monto: true, montoPagado: true, moneda: true, fechaVencimiento: true } }),
    prisma.suscripcion.findMany({ where: { activa: true }, select: { tarifa: true, moneda: true } }),
    filasCobros({ estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { lte: aDate(limitePorVencer) } }),
    opcionesCuentas(),
    prisma.pedidoCambio.findMany({ where: { estado: "PRESUPUESTADO" }, include: { proyecto: { select: { id: true, nombre: true } } }, orderBy: { presupuestadoAt: "asc" } }),
    prisma.pedidoCambio.findMany({ where: { estado: "PEDIDO", origen: "PORTAL" }, include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } }, orderBy: { createdAt: "asc" } }),
    renovacionesProximas(),
    prisma.monitor.findMany({ where: { estado: "CAIDO", pausado: false }, include: { proyecto: { select: { id: true, nombre: true } }, incidentes: { where: { fin: null }, take: 1 } } }),
    costosSinCargar(periodo),
    prisma.proyecto.groupBy({ by: ["estado"], _count: true }),
    valorCotizacion(h),
  ]);

  const hD = aDate(h);
  const saldoDe = (c: { monto: unknown; montoPagado: unknown }) => dec(c.monto as string).sub(dec(c.montoPagado as string));
  const pendiente = totalesPorMoneda(abiertos, saldoDe, (c) => c.moneda);
  const vencido = totalesPorMoneda(abiertos.filter((c) => c.fechaVencimiento < hD), saldoDe, (c) => c.moneda);
  const mrr = totalesPorMoneda(subs, (x) => x.tarifa, (x) => x.moneda);
  const enLocal = (t: { ARS: InstanceType<typeof D>; USD: InstanceType<typeof D> }) => t.ARS.add(cot ? t.USD.mul(cot) : 0);
  const sub = (t: { ARS: InstanceType<typeof D>; USD: InstanceType<typeof D> }) => (!t.USD.isZero() ? `${formatMonto(t.ARS, "ARS")} + ${formatMonto(t.USD, "USD")}` : undefined);

  return (
    <>
      <Encabezado titulo="¿Qué tenemos que atender hoy en Kodra?" subtitulo={`${formatFechaLarga(h)} · ${nombrePeriodoCap(periodo)}`} acciones={<WidgetCotizacion />} />

      <div className="mb-2 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi etiqueta="Cobrado en el mes" tono="ok" valor={formatMonto(resumen.cobradoClientes, "ARS")} href="/cobros?tab=pagos" detalle={`${resumen.porProyecto.size} proyecto(s)`} />
        <Kpi etiqueta="Gastos del mes" tono="warn" valor={formatMonto(resumen.gastos, "ARS")} href="/finanzas" />
        <Kpi etiqueta="Neto para reparto" tono={liq.neto.isNeg() ? "danger" : "ok"} valor={formatMonto(liq.neto, "ARS")} href="/socios" />
        <Kpi etiqueta="Pendiente de cobro" valor={formatMonto(enLocal(pendiente), "ARS")} detalle={sub(pendiente)} href="/cobros" />
        <Kpi etiqueta="Vencido" tono={vencido.ARS.isZero() && vencido.USD.isZero() ? "ok" : "danger"} valor={formatMonto(enLocal(vencido), "ARS")} detalle={sub(vencido)} href="/cobros?tab=vencidos&mes=todos" />
        <Kpi etiqueta="Recurrente (mantenimiento)" tono="ok" valor={formatMonto(enLocal(mrr), "ARS")} detalle={sub(mrr) ?? `${subs.length} plan(es) activos`} href="/planes" />
      </div>
      <p className="mb-5 text-xs text-k-dim">{aclaracionMes(periodo)} Montos en USD convertidos a la cotización vigente.</p>

      {resumen.porProyecto.size > 0 && (
        <div className="card-pad mb-5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-k-dim">Cobrado por proyecto en {nombrePeriodoCap(periodo)}</p>
          <div className="flex flex-wrap gap-2">
            {[...resumen.porProyecto.entries()]
              .filter(([, p]) => p.cobrado.gt(0))
              .sort((a, b) => b[1].cobrado.cmp(a[1].cobrado))
              .map(([id, p]) => (
                <Link key={id} href={`/proyectos/${id}?s=cobros`} className="rounded-lg border border-k-border bg-k-bg2 px-3 py-1.5 text-sm hover:border-k-brand/50">
                  {p.nombre} <span className="num text-k-mint">{formatMonto(p.cobrado, "ARS")}</span>
                </Link>
              ))}
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Bandeja titulo="Cobros vencidos y por vencer" cantidad={cobrosBandeja.length} href="/cobros?tab=vencidos&mes=todos" tono={cobrosBandeja.some((c) => c.vencido) ? "danger" : "warn"}>
            <TablaCobros filas={cobrosBandeja} cuentas={cuentas} hoy={h} acciones={{ pagar: accionRegistrarPago, recibo: accionEmitirRecibo, anular: accionAnularCobro, reabrir: accionReabrirCobro, editar: accionEditarCobro }} />
          </Bandeja>
          <div className="grid gap-5 lg:grid-cols-2">
            <Bandeja titulo="Presupuestos aguardando respuesta" cantidad={presupuestos.length} href="/cambios?estado=PRESUPUESTADO" tono="warn">
              <ul className="space-y-2 text-sm">
                {presupuestos.map((p) => (
                  <li key={p.id}>
                    <Link href={`/proyectos/${p.proyecto.id}?s=cambios`} className="hover:text-k-mint">
                      {p.titulo}
                    </Link>
                    <span className="block text-xs text-k-dim">
                      {p.proyecto.nombre} · {p.monto && p.moneda ? formatMonto(p.monto, p.moneda) : ""} · enviado {formatFechaHora(p.presupuestadoAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </Bandeja>
            <Bandeja titulo="Solicitudes del portal" cantidad={solicitudes.length} href="/cambios?estado=PEDIDO" tono="warn">
              <ul className="space-y-2 text-sm">
                {solicitudes.map((p) => (
                  <li key={p.id}>
                    <Link href={`/proyectos/${p.proyecto.id}?s=cambios`} className="hover:text-k-mint">
                      {p.titulo}
                    </Link>
                    <span className="block text-xs text-k-dim">
                      {p.proyecto.cliente.nombre} · {p.proyecto.nombre} · {formatFechaHora(p.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </Bandeja>
            <Bandeja titulo="Renovaciones próximas" cantidad={renovaciones.length} href="/servicios" tono="warn">
              <ul className="space-y-2 text-sm">
                {renovaciones.map((r) => (
                  <li key={r.id} className="flex justify-between gap-2">
                    <Link href={`/proyectos/${r.proyecto.id}?s=renovaciones`} className="hover:text-k-mint">
                      {r.descripcion} <span className="text-xs text-k-dim">· {r.proyecto.nombre}</span>
                    </Link>
                    <span className={`num whitespace-nowrap text-xs ${r.vencimiento < hD ? "text-red-300" : "text-amber-300"}`}>{formatFecha(r.vencimiento)}</span>
                  </li>
                ))}
              </ul>
            </Bandeja>
            <Bandeja titulo="Costos variables sin cargar" cantidad={costos.length} href="/servicios" tono="warn">
              <ul className="space-y-2 text-sm">
                {costos.map((c) => (
                  <li key={c.id}>
                    <Link href={`/proyectos/${c.proyecto.id}?s=costos`} className="hover:text-k-mint">
                      {c.nombre} <span className="text-xs text-k-dim">· {c.proyecto.nombre}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Bandeja>
          </div>
        </div>
        <div className="space-y-5">
          <Bandeja titulo="Sitios caídos" cantidad={caidos.length} href="/monitoreo" tono="danger">
            <ul className="space-y-2 text-sm">
              {caidos.map((m) => (
                <li key={m.id}>
                  <Link href={`/proyectos/${m.proyecto.id}?s=monitoreo`} className="flex items-center gap-2 text-red-300">
                    <Semaforo color="rojo" /> {m.proyecto.nombre} · {m.nombre}
                  </Link>
                  {m.incidentes[0] && <span className="ml-5 text-xs text-k-dim">Desde {formatFechaHora(m.incidentes[0].inicio)}</span>}
                </li>
              ))}
            </ul>
          </Bandeja>
          <Seccion titulo={`Liquidación de ${nombrePeriodoCap(periodo)}`} acciones={<Link href="/socios" className="btn-ghost btn-sm">Detalle</Link>}>
            <ul className="space-y-2 text-sm">
              {liq.filas.map((f) => (
                <li key={f.socioId} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: f.color }} />
                    {f.nombre}
                  </span>
                  <span className={`num ${f.saldo.isNeg() ? "text-red-300" : "text-k-mint"}`}>
                    {f.saldo.isNeg() ? "debe " : "a cobrar "}
                    {formatMonto(f.saldo.abs(), "ARS")}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-k-dim">{liq.cerrada ? "Mes cerrado." : "Mes abierto: los saldos se actualizan en tiempo real."}</p>
          </Seccion>
          <Seccion titulo="Proyectos por estado" acciones={<Link href="/proyectos" className="btn-ghost btn-sm">Tablero</Link>}>
            <ul className="space-y-2 text-sm">
              {(Object.keys(ESTADO_PROYECTO) as Array<keyof typeof ESTADO_PROYECTO>).map((e) => (
                <li key={e} className="flex items-center justify-between">
                  <span className={claseEstadoProyecto(e)}>{ESTADO_PROYECTO[e]}</span>
                  <span className="num">{proyectosPorEstado.find((x) => x.estado === e)?._count ?? 0}</span>
                </li>
              ))}
            </ul>
          </Seccion>
        </div>
      </div>
    </>
  );
}

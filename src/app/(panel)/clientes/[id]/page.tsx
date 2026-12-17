import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Kpi, Seccion, TablaWrap, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { ESTADO_CLIENTE, ESTADO_PROYECTO, MEDIO_PAGO, TIPO_BITACORA, TIPO_PROYECTO, claseEstadoProyecto } from "@/lib/etiquetas";
import { formatMonto } from "@/lib/dinero";
import { formatFecha, formatFechaHora } from "@/lib/fechas";
import { saldoPorMoneda } from "@/modules/clientes/servicio";
import { LogoMini } from "@/components/panel/LogoMini";
import { CamposCliente } from "../CamposCliente";
import { borrarCliente, guardarCliente } from "../acciones";
import { AccesosPortal } from "./AccesosPortal";

export const metadata: Metadata = { title: "Ficha de cliente" };

export default async function FichaCliente({ params }: { params: Promise<{ id: string }> }) {
  await requiereSocio();
  const { id } = await params;
  const c = await prisma.cliente.findUnique({
    where: { id },
    include: {
      proyectos: { orderBy: { createdAt: "desc" }, include: { socioReferente: { select: { nombre: true } } } },
      usuarios: { orderBy: { nombre: "asc" } },
    },
  });
  if (!c) notFound();
  const [saldo, pagos, historial] = await Promise.all([
    saldoPorMoneda({ proyecto: { clienteId: id } }),
    prisma.pagoItem.findMany({
      where: { cobro: { proyecto: { clienteId: id } }, pago: { anulado: false } },
      include: { pago: { include: { cuenta: true } }, cobro: { include: { proyecto: { select: { nombre: true } } } } },
      orderBy: { pago: { fecha: "desc" } },
      take: 50,
    }),
    prisma.bitacoraProyecto.findMany({
      where: { proyecto: { clienteId: id } },
      include: { proyecto: { select: { nombre: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
  ]);
  const totalPagado = pagos.reduce(
    (acc, p) => {
      acc[p.moneda] = acc[p.moneda].add(p.monto);
      return acc;
    },
    { ARS: saldo.saldo.ARS.mul(0), USD: saldo.saldo.ARS.mul(0) }
  );

  return (
    <>
      <Encabezado
        volver={{ href: "/clientes", texto: "Clientes" }}
        titulo={
          <span className="flex items-center gap-3">
            <LogoMini assetId={c.logoId} nombre={c.nombre} size={40} />
            {c.nombre}
          </span>
        }
        subtitulo={
          <span className="flex flex-wrap items-center gap-2">
            <span className={c.estado === "ACTIVO" ? "badge-ok" : c.estado === "POTENCIAL" ? "badge-info" : "badge-mute"}>{ESTADO_CLIENTE[c.estado]}</span>
            {c.razonSocial && <span>{c.razonSocial}</span>}
            {c.publicable && <span className="badge-info">Publicado en la web</span>}
          </span>
        }
        acciones={
          <>
            <Link href={`/proyectos/nuevo?cliente=${c.id}`} className="btn-primary">
              + Proyecto
            </Link>
            <AbrirDialogo boton="Editar" titulo="Editar cliente" className="btn-secondary" ancho="max-w-2xl">
              <FormAccion action={guardarCliente}>
                <CamposCliente c={c} />
                <div className="flex justify-end">
                  <BotonEnviar>Guardar cambios</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
            <BotonConfirmar
              action={borrarCliente}
              campos={{ id: c.id }}
              titulo="Eliminar cliente"
              mensaje={`¿Eliminar a ${c.nombre}? Si tiene proyectos, cobros o movimientos asociados el sistema no lo permitirá y te explicará el motivo.`}
              textoConfirmar="Eliminar"
              className="btn-danger"
            >
              Eliminar
            </BotonConfirmar>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          etiqueta="Saldo pendiente"
          valor={
            <>
              {formatMonto(saldo.saldo.ARS, "ARS")}
              {!saldo.saldo.USD.isZero() && <span className="block text-base">{formatMonto(saldo.saldo.USD, "USD")}</span>}
            </>
          }
          detalle={`${saldo.cantidad} cobro(s) abiertos`}
        />
        <Kpi
          etiqueta="Vencido"
          tono={saldo.vencido.ARS.isZero() && saldo.vencido.USD.isZero() ? "ok" : "danger"}
          valor={
            <>
              {formatMonto(saldo.vencido.ARS, "ARS")}
              {!saldo.vencido.USD.isZero() && <span className="block text-base">{formatMonto(saldo.vencido.USD, "USD")}</span>}
            </>
          }
          detalle={saldo.proximoVencimiento ? `Próximo vencimiento: ${formatFecha(saldo.proximoVencimiento)}` : "Sin vencimientos próximos"}
        />
        <Kpi
          etiqueta="Pagos recibidos"
          tono="ok"
          valor={
            <>
              {formatMonto(totalPagado.ARS, "ARS")}
              {!totalPagado.USD.isZero() && <span className="block text-base">{formatMonto(totalPagado.USD, "USD")}</span>}
            </>
          }
          detalle="Últimos 50 pagos"
        />
        <Kpi etiqueta="Proyectos" valor={c.proyectos.length} detalle={`${c.proyectos.filter((p) => p.estado !== "CERRADO").length} activos`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Seccion titulo="Proyectos">
            {c.proyectos.length === 0 ? (
              <Vacio titulo="Sin proyectos" texto="Creá el primer proyecto para este cliente." />
            ) : (
              <ul className="divide-y divide-k-border">
                {c.proyectos.map((p) => (
                  <li key={p.id}>
                    <Link href={`/proyectos/${p.id}`} className="flex items-center gap-3 py-3 hover:text-k-mint">
                      <LogoMini assetId={p.logoId} nombre={p.nombre} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.nombre}</span>
                        <span className="block text-xs text-k-dim">
                          {TIPO_PROYECTO[p.tipo]} · Referente: {p.socioReferente?.nombre ?? "sin asignar"}
                        </span>
                      </span>
                      <span className={claseEstadoProyecto(p.estado)}>{ESTADO_PROYECTO[p.estado]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>

          <Seccion titulo="Pagos recibidos">
            {pagos.length === 0 ? (
              <p className="text-sm text-k-muted">Todavía no se registraron pagos.</p>
            ) : (
              <TablaWrap>
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Concepto</th>
                      <th className="hidden sm:table-cell">Medio / cuenta</th>
                      <th className="text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagos.map((p) => (
                      <tr key={p.id}>
                        <td className="num whitespace-nowrap">{formatFecha(p.pago.fecha)}</td>
                        <td>
                          <span className="block">{p.cobro.descripcion}</span>
                          <span className="text-xs text-k-dim">{p.cobro.proyecto.nombre}</span>
                        </td>
                        <td className="hidden text-k-muted sm:table-cell">
                          {MEDIO_PAGO[p.pago.medio]} · {p.pago.cuenta.nombre}
                        </td>
                        <td className="num text-right">
                          {formatMonto(p.monto, p.moneda)}
                          {p.moneda === "USD" && <span className="block text-xs text-k-dim">≈ {formatMonto(p.montoLocal, "ARS")}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TablaWrap>
            )}
          </Seccion>

          <Seccion titulo="Historial completo">
            {historial.length === 0 ? (
              <p className="text-sm text-k-muted">Sin movimientos registrados.</p>
            ) : (
              <ol className="space-y-3">
                {historial.map((h) => (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <span className="badge-mute h-fit">{TIPO_BITACORA[h.tipo]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block">{h.mensaje}</span>
                      <span className="text-xs text-k-dim">
                        {h.proyecto.nombre} · {formatFechaHora(h.createdAt)} · {h.autorNombre}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Seccion>
        </div>

        <div className="space-y-5">
          <Seccion titulo="Datos">
            <dl className="space-y-2 text-sm">
              {[
                ["Email", c.email],
                ["Teléfono", c.telefono],
                ["WhatsApp", c.whatsapp],
                ["CUIT", c.cuit],
                ["Condición IVA", c.condicionIva],
                ["Domicilio fiscal", c.domicilioFiscal],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-k-dim">{k}</dt>
                  <dd className="text-right">{v || "—"}</dd>
                </div>
              ))}
            </dl>
            {c.notasInternas && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-k-bg2 p-3 text-sm text-k-muted">{c.notasInternas}</p>}
          </Seccion>
          <AccesosPortal clienteId={c.id} usuarios={c.usuarios} />
        </div>
      </div>
    </>
  );
}

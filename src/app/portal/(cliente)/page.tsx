import Link from "next/link";
import { requierePortal } from "@/lib/auth/sesion";
import { Barra, Kpi, Seccion } from "@/components/ui/Basicos";
import { LogoMini } from "@/components/panel/LogoMini";
import { TablaCobrosCliente } from "@/components/portal/TablaCobrosCliente";
import { formatFecha } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { cobrosCliente, proyectosCliente, resumenCuenta } from "@/modules/portal/consultas";

export const metadata = { title: "Inicio" };

function Monto({ ars, usd }: { ars: string; usd: string }) {
  const partes = [Number(ars) ? formatMonto(ars, "ARS") : null, Number(usd) ? formatMonto(usd, "USD") : null].filter(Boolean);
  return <>{partes.length ? partes.join(" + ") : formatMonto(0, "ARS")}</>;
}

export default async function PortalInicio() {
  const s = await requierePortal();
  const cid = s.usuario.clienteId!;
  const [resumen, proyectos, pendientes] = await Promise.all([resumenCuenta(cid), proyectosCliente(cid), cobrosCliente(cid, { soloPendientes: true })]);
  const vencidos = pendientes.filter((c) => c.vencido);
  return (
    <>
      <h1 className="h1 mb-1">Hola, {s.usuario.nombre.split(" ")[0]}</h1>
      <p className="mb-5 text-sm text-k-muted">Este es el estado de tus proyectos y de tu cuenta con Kodra.</p>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Saldo pendiente" valor={<Monto ars={resumen.saldo.ARS} usd={resumen.saldo.USD} />} detalle={`${resumen.cobrosPendientes} cobro(s)`} />
        <Kpi etiqueta="Vencido" valor={<Monto ars={resumen.vencido.ARS} usd={resumen.vencido.USD} />} tono={vencidos.length ? "danger" : "ok"} detalle={vencidos.length ? `${vencidos.length} cobro(s) vencido(s)` : "Sin deudas vencidas"} />
        <Kpi etiqueta="Próximo vencimiento" valor={resumen.proximoVencimiento ? formatFecha(resumen.proximoVencimiento) : "—"} />
        <Kpi etiqueta="Planes activos" valor={resumen.planes.length} detalle={resumen.planes.map((p) => p.plan).join(", ") || undefined} />
      </div>

      <h2 className="h2 mb-3">Tus proyectos</h2>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {proyectos.map((p) => (
          <Link key={p.id} href={`/portal/proyectos/${p.id}`} className="card-pad block transition hover:border-k-dim" style={{ borderTop: `3px solid ${p.color}` }}>
            <div className="flex items-center gap-3">
              <LogoMini assetId={p.logoId} nombre={p.nombre} size={36} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{p.nombre}</p>
                <p className="text-xs text-k-muted">{p.tipoTexto}</p>
              </div>
            </div>
            <p className="mt-3 flex items-center justify-between text-sm">
              <span className="badge-info">{p.estadoTexto}</span>
              {p.fechaEntrega && <span className="num text-xs text-k-muted">Entrega {formatFecha(p.fechaEntrega)}</span>}
            </p>
            {p.avance !== null && (
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-k-dim">
                  <span>Avance</span>
                  <span className="num">{p.avance} %</span>
                </div>
                <Barra valor={p.avance} />
              </div>
            )}
          </Link>
        ))}
        {proyectos.length === 0 && <p className="text-sm text-k-muted">Todavía no hay proyectos asociados a tu empresa.</p>}
      </div>

      <Seccion titulo="Cobros pendientes y vencidos" className="mb-5" acciones={<Link href="/portal/pagos" className="link text-sm">Ver historial de pagos</Link>}>
        <TablaCobrosCliente cobros={pendientes} />
      </Seccion>

      {resumen.planes.length > 0 && (
        <Seccion titulo="Planes de mantenimiento activos">
          <ul className="divide-y divide-k-border">
            {resumen.planes.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">
                    {p.plan} <span className="text-sm font-normal text-k-muted">· {p.proyecto.nombre}</span>
                  </p>
                  <p className="text-xs text-k-muted">{p.alcance}</p>
                </div>
                <p className="num text-sm">
                  {formatMonto(p.tarifa, p.moneda as "ARS" | "USD")} / mes <span className="text-xs text-k-dim">· vence el día {p.diaCobro}</span>
                </p>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </>
  );
}

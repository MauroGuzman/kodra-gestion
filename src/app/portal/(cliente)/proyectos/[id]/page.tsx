import { notFound } from "next/navigation";
import Link from "next/link";
import { requierePortal } from "@/lib/auth/sesion";
import { Barra, Encabezado, Seccion } from "@/components/ui/Basicos";
import { LogoMini } from "@/components/panel/LogoMini";
import { TablaCobrosCliente } from "@/components/portal/TablaCobrosCliente";
import { formatFecha } from "@/lib/fechas";
import { cobrosCliente, presupuestosCliente, proyectosCliente } from "@/modules/portal/consultas";

export const metadata = { title: "Proyecto" };

const ETAPAS = ["PROPUESTA", "EN_DESARROLLO", "ENTREGADO", "EN_MANTENIMIENTO"] as const;
const NOMBRE_ETAPA: Record<string, string> = { PROPUESTA: "Propuesta", EN_DESARROLLO: "Desarrollo", ENTREGADO: "Entregado", EN_MANTENIMIENTO: "Mantenimiento" };

export default async function PortalProyecto({ params }: { params: Promise<{ id: string }> }) {
  const s = await requierePortal();
  const { id } = await params;
  const cid = s.usuario.clienteId!;
  const [p] = await proyectosCliente(cid, id);
  if (!p) notFound();
  const [cobros, pedidos] = await Promise.all([cobrosCliente(cid, { proyectoId: id }), presupuestosCliente(cid, id)]);
  const idx = ETAPAS.indexOf(p.estado as (typeof ETAPAS)[number]);
  return (
    <>
      <Encabezado
        volver={{ href: "/portal", texto: "Inicio" }}
        titulo={
          <span className="flex items-center gap-3">
            <LogoMini assetId={p.logoId} nombre={p.nombre} size={40} />
            {p.nombre}
          </span>
        }
        subtitulo={`${p.tipoTexto}${p.fechaInicio ? ` · inicio ${formatFecha(p.fechaInicio)}` : ""}${p.fechaEntrega ? ` · entrega ${formatFecha(p.fechaEntrega)}` : ""}`}
        acciones={
          <Link href={`/portal/solicitudes?proyecto=${p.id}`} className="btn-primary">
            Solicitar una funcionalidad
          </Link>
        }
      />
      <Seccion titulo="Estado del proyecto" className="mb-5">
        {p.estado === "CERRADO" ? (
          <p className="text-sm text-k-muted">Proyecto cerrado.</p>
        ) : (
          <ol className="grid grid-cols-4 gap-2" aria-label="Etapas">
            {ETAPAS.map((e, i) => (
              <li key={e} className="text-center">
                <div className={`h-1.5 rounded-full ${i <= idx ? "bg-k-brand" : "bg-k-card2"}`} />
                <p className={`mt-1.5 text-xs ${i === idx ? "font-semibold text-k-mint" : i < idx ? "text-k-muted" : "text-k-dim"}`}>{NOMBRE_ETAPA[e]}</p>
              </li>
            ))}
          </ol>
        )}
        {p.url && (
          <p className="mt-4 text-sm">
            Sitio:{" "}
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="link">
              {p.url}
            </a>
          </p>
        )}
        {p.checklists.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {p.checklists.map((c, i) => (
              <div key={i}>
                <div className="mb-1 flex justify-between text-xs text-k-muted">
                  <span>{c.nombre}</span>
                  <span className="num">
                    {c.completados}/{c.total}
                  </span>
                </div>
                <Barra valor={c.total ? (c.completados / c.total) * 100 : 0} />
              </div>
            ))}
          </div>
        )}
      </Seccion>
      <Seccion titulo="Cobros del proyecto" className="mb-5">
        <TablaCobrosCliente cobros={cobros} mostrarProyecto={false} />
      </Seccion>
      <Seccion titulo="Solicitudes y presupuestos">
        {pedidos.length === 0 ? (
          <p className="text-sm text-k-muted">Sin solicitudes.</p>
        ) : (
          <ul className="divide-y divide-k-border text-sm">
            {pedidos.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                <span>{c.titulo}</span>
                <span className={c.estado === "PRESUPUESTADO" ? "badge-warn" : c.estado === "APROBADO" || c.estado === "ENTREGADO" ? "badge-ok" : "badge"}>{c.estadoTexto}</span>
              </li>
            ))}
          </ul>
        )}
      </Seccion>
    </>
  );
}

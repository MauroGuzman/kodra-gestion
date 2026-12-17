import { requierePortal } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Seccion, Vacio } from "@/components/ui/Basicos";
import { BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoSelect, FormAccion } from "@/components/ui/Form";
import { formatFecha, formatFechaHora } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { presupuestosCliente } from "@/modules/portal/consultas";
import { responderPresupuesto, solicitarFuncionalidad } from "../../acciones";

export const metadata = { title: "Solicitudes" };

export default async function PortalSolicitudes({ searchParams }: { searchParams: Promise<{ proyecto?: string }> }) {
  const s = await requierePortal();
  const cid = s.usuario.clienteId!;
  const sp = await searchParams;
  const [proyectos, pedidos] = await Promise.all([
    prisma.proyecto.findMany({ where: { clienteId: cid, estado: { not: "CERRADO" } }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
    presupuestosCliente(cid),
  ]);
  const aResponder = pedidos.filter((p) => p.estado === "PRESUPUESTADO");
  const resto = pedidos.filter((p) => p.estado !== "PRESUPUESTADO");
  const admin = s.usuario.esAdminCliente;

  return (
    <>
      <Encabezado titulo="Solicitudes y presupuestos" subtitulo="Pedí nuevas funcionalidades y respondé los presupuestos que te enviamos." />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Seccion titulo="Nueva solicitud">
          {proyectos.length === 0 ? (
            <p className="text-sm text-k-muted">No tenés proyectos activos.</p>
          ) : (
            <FormAccion action={solicitarFuncionalidad} resetAlExito>
              <CampoSelect nombre="proyectoId" etiqueta="Proyecto" opciones={proyectos.map((p) => ({ valor: p.id, texto: p.nombre }))} defecto={sp.proyecto} />
              <Campo nombre="titulo" etiqueta="¿Qué necesitás?" requerido placeholder="Ej.: exportar ventas a Excel" />
              <CampoArea nombre="descripcion" etiqueta="Detalle" filas={5} requerido placeholder="Contanos cómo te gustaría que funcione, quién lo usaría y si hay una fecha deseada." />
              <div className="flex justify-end">
                <BotonEnviar>Enviar solicitud</BotonEnviar>
              </div>
            </FormAccion>
          )}
        </Seccion>
        <div className="space-y-5">
          <Seccion titulo={`Presupuestos para responder (${aResponder.length})`}>
            {aResponder.length === 0 ? (
              <p className="text-sm text-k-muted">No hay presupuestos pendientes de respuesta.</p>
            ) : (
              <ul className="space-y-3">
                {aResponder.map((c) => (
                  <li key={c.id} className="rounded-xl border border-k-warn/30 bg-k-warn/5 p-4">
                    <p className="font-medium">{c.titulo}</p>
                    <p className="text-xs text-k-muted">
                      {c.proyecto.nombre} · presupuestado el {c.presupuestadoAt ? formatFechaHora(new Date(c.presupuestadoAt)) : "—"}
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm text-k-muted">{c.descripcion}</p>
                    <p className="num mt-2 text-lg font-semibold">
                      {formatMonto(c.monto, c.moneda as "ARS" | "USD")}
                      {c.plazoDias && <span className="ml-2 text-sm font-normal text-k-muted">· plazo estimado {c.plazoDias} días</span>}
                    </p>
                    {admin ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <BotonConfirmar action={responderPresupuesto} campos={{ id: c.id, aprobar: "1" }} titulo="Aprobar presupuesto" mensaje={`Al aprobar "${c.titulo}" por ${formatMonto(c.monto, c.moneda as "ARS" | "USD")} se generará el cobro correspondiente.`} textoConfirmar="Aprobar" peligro={false} className="btn-primary btn-sm">
                          Aprobar
                        </BotonConfirmar>
                        <BotonConfirmar action={responderPresupuesto} campos={{ id: c.id, aprobar: "0" }} titulo="Rechazar presupuesto" mensaje={`¿Rechazar "${c.titulo}"?`} conMotivo="Motivo (opcional)" textoConfirmar="Rechazar" className="btn-ghost btn-sm">
                          Rechazar
                        </BotonConfirmar>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-k-dim">Sólo los administradores de tu empresa pueden aprobar o rechazar presupuestos.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Seccion>
          <Seccion titulo="Historial">
            {resto.length === 0 ? (
              <Vacio titulo="Sin solicitudes todavía" />
            ) : (
              <ul className="divide-y divide-k-border">
                {resto.map((c) => (
                  <li key={c.id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium">{c.titulo}</p>
                        <p className="text-xs text-k-muted">
                          {c.proyecto.nombre} · {formatFecha(c.solicitadoAt.slice(0, 10))}
                          {c.monto && ` · ${formatMonto(c.monto, c.moneda as "ARS" | "USD")}`}
                        </p>
                        {c.respuestaNota && <p className="mt-1 text-xs text-k-dim">Nota: {c.respuestaNota}</p>}
                      </div>
                      <span className={c.estado === "APROBADO" || c.estado === "ENTREGADO" ? "badge-ok" : c.estado === "RECHAZADO" ? "badge-danger" : "badge"}>{c.estado === "PEDIDO" ? "En análisis" : c.estadoTexto}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>
        </div>
      </div>
    </>
  );
}

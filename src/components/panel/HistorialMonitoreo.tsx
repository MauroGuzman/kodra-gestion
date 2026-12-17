import { prisma } from "@/lib/db";
import { TablaWrap } from "@/components/ui/Basicos";
import { formatFechaHora } from "@/lib/fechas";
import { ESTADO_MONITOR } from "@/lib/etiquetas";
import { duracionTexto } from "@/modules/monitoreo/servicio";

/** RF-MON-02 / RF-MON-03: últimos chequeos e incidentes. */
export async function HistorialMonitoreo({ monitorIds, mostrarMonitor = true }: { monitorIds: string[]; mostrarMonitor?: boolean }) {
  if (!monitorIds.length) return null;
  const [chequeos, incidentes] = await Promise.all([
    prisma.chequeoMonitor.findMany({ where: { monitorId: { in: monitorIds } }, include: { monitor: { select: { nombre: true } } }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.incidenteMonitor.findMany({ where: { monitorId: { in: monitorIds } }, include: { monitor: { select: { nombre: true } } }, orderBy: { inicio: "desc" }, take: 20 }),
  ]);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Incidentes</h3>
        {incidentes.length === 0 ? (
          <p className="text-sm text-k-muted">Sin incidentes registrados.</p>
        ) : (
          <ul className="divide-y divide-k-border text-sm">
            {incidentes.map((i) => (
              <li key={i.id} className="py-2">
                <p className="flex flex-wrap items-center gap-2">
                  {i.fin ? <span className="badge-ok">Resuelto</span> : <span className="badge-danger">Abierto</span>}
                  {mostrarMonitor && <span className="font-medium">{i.monitor.nombre}</span>}
                  <span className="text-xs text-k-muted">{formatFechaHora(i.inicio)}</span>
                </p>
                <p className="text-xs text-k-muted">
                  {i.causa ?? "Sin respuesta"}
                  {i.duracionSeg != null && ` · duración ${duracionTexto(i.duracionSeg)}`}
                  {i.notificado && " · socios notificados"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Últimos chequeos</h3>
        <TablaWrap>
          <table className="tabla text-xs">
            <thead>
              <tr>
                <th>Fecha</th>
                {mostrarMonitor && <th>Monitor</th>}
                <th>Estado</th>
                <th className="text-right">HTTP</th>
                <th className="text-right">Tiempo</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {chequeos.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap">{formatFechaHora(c.createdAt)}</td>
                  {mostrarMonitor && <td>{c.monitor.nombre}</td>}
                  <td className={c.estado === "EN_LINEA" ? "text-k-mint" : c.estado === "CAIDO" ? "text-red-300" : ""}>{ESTADO_MONITOR[c.estado]}</td>
                  <td className="num text-right">{c.httpStatus ?? "—"}</td>
                  <td className="num text-right">{c.latenciaMs != null ? `${c.latenciaMs} ms` : "—"}</td>
                  <td className="max-w-[16rem] truncate text-k-muted" title={c.error ?? ""}>
                    {c.error ?? "OK"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TablaWrap>
      </div>
    </div>
  );
}

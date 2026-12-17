import { TablaWrap } from "@/components/ui/Basicos";
import { formatFecha } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import type { cobrosCliente } from "@/modules/portal/consultas";

type Fila = Awaited<ReturnType<typeof cobrosCliente>>[number];

export function TablaCobrosCliente({ cobros, mostrarProyecto = true }: { cobros: Fila[]; mostrarProyecto?: boolean }) {
  if (!cobros.length) return <p className="text-sm text-k-muted">No hay cobros para mostrar.</p>;
  return (
    <TablaWrap>
      <table className="tabla">
        <thead>
          <tr>
            <th>Concepto</th>
            {mostrarProyecto && <th>Proyecto</th>}
            <th>Vence</th>
            <th className="text-right">Importe</th>
            <th className="text-right">Saldo</th>
            <th>Estado</th>
            <th>Recibo</th>
          </tr>
        </thead>
        <tbody>
          {cobros.map((c) => (
            <tr key={c.id}>
              <td>
                {c.descripcion}
                <span className="block text-xs text-k-dim">{c.tipoTexto}</span>
              </td>
              {mostrarProyecto && <td className="text-k-muted">{c.proyecto.nombre}</td>}
              <td className={`num whitespace-nowrap ${c.vencido ? "text-red-300" : ""}`}>{formatFecha(c.vencimiento)}</td>
              <td className="num text-right whitespace-nowrap">{formatMonto(c.monto, c.moneda)}</td>
              <td className="num text-right whitespace-nowrap">{c.estado === "PAGADO" ? "—" : formatMonto(c.saldo, c.moneda)}</td>
              <td>
                <span className={c.vencido ? "badge-danger" : c.estado === "PAGADO" ? "badge-ok" : c.estado === "PARCIAL" ? "badge-warn" : "badge"}>{c.vencido ? "Vencido" : c.estadoTexto}</span>
              </td>
              <td>
                {c.recibos.map((r) => (
                  <a key={r.id} href={`/api/documentos/${r.id}/pdf`} target="_blank" rel="noopener" className="link mr-2 whitespace-nowrap text-xs">
                    PDF N° {String(r.numero).padStart(8, "0")}
                  </a>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TablaWrap>
  );
}

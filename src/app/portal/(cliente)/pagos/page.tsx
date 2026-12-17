import { requierePortal } from "@/lib/auth/sesion";
import { Encabezado, Seccion, TablaWrap, Vacio } from "@/components/ui/Basicos";
import { TablaCobrosCliente } from "@/components/portal/TablaCobrosCliente";
import { formatFecha } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { cobrosCliente, pagosCliente } from "@/modules/portal/consultas";

export const metadata = { title: "Pagos y recibos" };

export default async function PortalPagos() {
  const s = await requierePortal();
  const cid = s.usuario.clienteId!;
  const [pagos, cobros] = await Promise.all([pagosCliente(cid), cobrosCliente(cid)]);
  return (
    <>
      <Encabezado titulo="Pagos y recibos" subtitulo="Historial de pagos recibidos por Kodra y comprobantes en PDF." />
      <Seccion titulo="Historial de pagos" className="mb-5">
        {pagos.length === 0 ? (
          <Vacio titulo="Todavía no registramos pagos" />
        ) : (
          <TablaWrap>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Conceptos</th>
                  <th className="text-right">Importe</th>
                  <th>Medio</th>
                  <th>Comprobante</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id}>
                    <td className="num whitespace-nowrap">{formatFecha(p.fecha)}</td>
                    <td>
                      {p.items.map((i) => (
                        <span key={i.cobroId} className="block">
                          {i.descripcion} <span className="text-xs text-k-dim">· {i.proyecto.nombre}</span>
                        </span>
                      ))}
                    </td>
                    <td className="num text-right whitespace-nowrap">
                      {p.items.map((i) => (
                        <span key={i.cobroId} className="block">
                          {formatMonto(i.monto, i.moneda as "ARS" | "USD")}
                        </span>
                      ))}
                    </td>
                    <td className="text-k-muted">{p.medioTexto}</td>
                    <td>
                      {p.comprobantes.map((d) => (
                        <a key={d.id} href={`/api/documentos/${d.id}/pdf`} target="_blank" rel="noopener" className="link whitespace-nowrap text-xs">
                          PDF N° {String(d.numero).padStart(8, "0")}
                        </a>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaWrap>
        )}
      </Seccion>
      <Seccion titulo="Todos los cobros">
        <TablaCobrosCliente cobros={cobros} />
      </Seccion>
    </>
  );
}

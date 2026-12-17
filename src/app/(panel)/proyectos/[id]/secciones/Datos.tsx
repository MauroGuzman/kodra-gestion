import type { Cliente, Proyecto, User } from "@prisma/client";
import { Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, FormAccion } from "@/components/ui/Form";
import { TIPO_PROYECTO } from "@/lib/etiquetas";
import { formatFecha } from "@/lib/fechas";
import { formatMonto } from "@/lib/dinero";
import { logoDesdeSitio } from "../../acciones";

export function SeccionDatos({
  p,
  socio,
}: {
  p: Proyecto & { cliente: Cliente; socioReferente: Pick<User, "nombre"> | null; colaboradores: Array<{ user: Pick<User, "nombre" | "id"> }> };
  socio: boolean;
}) {
  const filas: Array<[string, React.ReactNode]> = [
    ["Cliente", p.cliente.nombre],
    ["Tipo", TIPO_PROYECTO[p.tipo]],
    ["Stack", p.stack.length ? p.stack.map((s) => <span key={s} className="badge-mute mr-1">{s}</span>) : "—"],
    ["Inicio", formatFecha(p.fechaInicio)],
    ["Entrega", formatFecha(p.fechaEntrega)],
    ["Socio referente", p.socioReferente?.nombre ?? "Sin asignar"],
    ["Colaboradores", p.colaboradores.map((c) => c.user.nombre).join(", ") || "—"],
  ];
  if (socio) filas.splice(5, 0, ["Monto del desarrollo", p.montoDesarrollo ? <span className="num">{formatMonto(p.montoDesarrollo, p.moneda)}</span> : "—"]);
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Seccion titulo="Datos del proyecto" className="lg:col-span-2">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {filas.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-k-dim">{k}</dt>
              <dd className="mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>
        {p.notasInternas && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-k-bg2 p-3 text-sm text-k-muted">{p.notasInternas}</p>}
      </Seccion>
      <div className="space-y-5">
        {socio && (
          <Seccion titulo="Logo">
            <p className="mb-3 text-sm text-k-muted">
              Origen actual: {p.logoOrigen === "FAVICON" ? "ícono extraído del sitio" : p.logoOrigen === "MANUAL" ? "subido manualmente" : "sin logo"}.
            </p>
            <FormAccion action={logoDesdeSitio} className="space-y-2">
              <input type="hidden" name="id" value={p.id} />
              <input name="url" type="url" className="input" placeholder={p.urlPublica ?? "https://sitio-en-produccion.com"} />
              <BotonEnviar className="btn-secondary w-full" pendiente="Descargando ícono…">
                Extraer ícono del sitio en producción
              </BotonEnviar>
            </FormAccion>
          </Seccion>
        )}
        {socio && (
          <Seccion titulo="Sitio público">
            <p className="text-sm">{p.publicable ? <span className="badge-ok">Publicado en el portfolio</span> : <span className="badge-mute">No publicado</span>}</p>
            {p.descripcionPublica && <p className="mt-2 text-sm text-k-muted">{p.descripcionPublica}</p>}
          </Seccion>
        )}
      </div>
    </div>
  );
}

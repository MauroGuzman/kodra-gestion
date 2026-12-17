import type { Proyecto } from "@prisma/client";
import { Campo, CampoArea, CampoCheck, CampoImporte, CampoSelect } from "@/components/ui/Form";
import { ESTADO_PROYECTO, TIPO_PROYECTO, opciones } from "@/lib/etiquetas";
import { aISO } from "@/lib/fechas";
import { formatNumero } from "@/lib/dinero";

type Op = { valor: string; texto: string };

export function CamposProyecto({
  p,
  clientes,
  socios,
  colaboradores,
  asignados = [],
  clienteDefecto,
}: {
  p?: Proyecto | null;
  clientes: Op[];
  socios: Op[];
  colaboradores: Op[];
  asignados?: string[];
  clienteDefecto?: string;
}) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nombre="nombre" etiqueta="Nombre del proyecto" defecto={p?.nombre} requerido className="sm:col-span-2" />
        <CampoSelect nombre="clienteId" etiqueta="Cliente" opciones={clientes} defecto={p?.clienteId ?? clienteDefecto} vacio="Elegí un cliente…" requerido />
        <CampoSelect nombre="tipo" etiqueta="Tipo" opciones={opciones(TIPO_PROYECTO)} defecto={p?.tipo ?? "SITIO_WEB"} />
        {!p && <CampoSelect nombre="estado" etiqueta="Estado inicial" opciones={opciones(ESTADO_PROYECTO)} defecto="PROPUESTA" />}
        <CampoSelect nombre="socioReferenteId" etiqueta="Socio referente" opciones={socios} defecto={p?.socioReferenteId} vacio="Sin asignar" />
        <Campo nombre="stack" etiqueta="Stack tecnológico" defecto={p?.stack.join(", ")} placeholder="Next.js, PostgreSQL, Tailwind" ayuda="Separado por comas" className="sm:col-span-2" />
        <Campo nombre="fechaInicio" etiqueta="Fecha de inicio" tipo="date" defecto={aISO(p?.fechaInicio)} />
        <Campo nombre="fechaEntrega" etiqueta="Fecha de entrega" tipo="date" defecto={aISO(p?.fechaEntrega)} />
        <CampoImporte nombre="montoDesarrollo" etiqueta="Monto del desarrollo" defecto={p?.montoDesarrollo ? formatNumero(p.montoDesarrollo) : undefined} />
        <CampoSelect nombre="moneda" etiqueta="Moneda" opciones={[{ valor: "ARS", texto: "Pesos (ARS)" }, { valor: "USD", texto: "Dólares (USD)" }]} defecto={p?.moneda ?? "ARS"} />
        <Campo nombre="color" etiqueta="Color identificatorio" tipo="color" defecto={p?.color ?? "#10B981"} />
      </div>
      {colaboradores.length > 0 && (
        <fieldset className="rounded-lg border border-k-border p-3">
          <legend className="px-1 text-xs text-k-muted">Colaboradores asignados</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {colaboradores.map((c) => (
              <label key={c.valor} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="colaboradores" value={c.valor} defaultChecked={asignados.includes(c.valor)} className="h-4 w-4 accent-[#10B981]" />
                {c.texto}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <CampoArea nombre="notasInternas" etiqueta="Notas internas" defecto={p?.notasInternas} />
      <div>
        <label className="label" htmlFor="f-logo">
          Logo (o extraelo luego desde el sitio en producción)
        </label>
        <input id="f-logo" type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon" className="input" />
        {p?.logoId && (
          <div className="mt-2">
            <CampoCheck nombre="quitarLogo" etiqueta="Quitar el logo actual" />
          </div>
        )}
      </div>
      <fieldset className="space-y-3 rounded-lg border border-k-border p-3">
        <legend className="px-1 text-xs text-k-muted">Sitio web público (portfolio)</legend>
        <CampoCheck nombre="publicable" etiqueta="Mostrar en el portfolio público" defecto={p?.publicable} />
        <CampoCheck nombre="destacado" etiqueta="Destacado en la portada" defecto={p?.destacado} />
        <Campo nombre="urlPublica" etiqueta="URL pública del proyecto" tipo="url" defecto={p?.urlPublica} />
        <CampoArea nombre="descripcionPublica" etiqueta="Descripción comercial pública" defecto={p?.descripcionPublica} filas={3} ayuda="Jamás se exponen montos, credenciales, notas internas ni propuestas en curso." />
      </fieldset>
    </>
  );
}

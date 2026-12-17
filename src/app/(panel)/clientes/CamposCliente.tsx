import type { Cliente } from "@prisma/client";
import { Campo, CampoArea, CampoCheck, CampoSelect } from "@/components/ui/Form";
import { ESTADO_CLIENTE, opciones } from "@/lib/etiquetas";

export function CamposCliente({ c }: { c?: Cliente | null }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nombre="nombre" etiqueta="Nombre comercial" defecto={c?.nombre} requerido className="sm:col-span-2" />
        <Campo nombre="razonSocial" etiqueta="Razón social" defecto={c?.razonSocial} />
        <CampoSelect nombre="estado" etiqueta="Estado" opciones={opciones(ESTADO_CLIENTE)} defecto={c?.estado ?? "POTENCIAL"} />
        <Campo nombre="email" etiqueta="Email" tipo="email" defecto={c?.email} />
        <Campo nombre="telefono" etiqueta="Teléfono" tipo="tel" defecto={c?.telefono} />
        <Campo nombre="whatsapp" etiqueta="WhatsApp" tipo="tel" defecto={c?.whatsapp} ayuda="Formato internacional: 549 381 555 1234" />
        <Campo nombre="cuit" etiqueta="CUIT" defecto={c?.cuit} inputMode="numeric" />
        <Campo nombre="condicionIva" etiqueta="Condición frente al IVA" defecto={c?.condicionIva} placeholder="Responsable inscripto, Monotributo…" />
        <Campo nombre="domicilioFiscal" etiqueta="Domicilio fiscal" defecto={c?.domicilioFiscal} />
      </div>
      <CampoArea nombre="notasInternas" etiqueta="Notas internas (nunca visibles para el cliente)" defecto={c?.notasInternas} />
      <div>
        <label className="label" htmlFor="f-logo">
          Logo
        </label>
        <input id="f-logo" type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon" className="input file:mr-3 file:rounded file:border-0 file:bg-k-card2 file:px-2 file:py-1 file:text-k-text" />
        {c?.logoId && (
          <div className="mt-2">
            <CampoCheck nombre="quitarLogo" etiqueta="Quitar el logo actual" />
          </div>
        )}
      </div>
      <fieldset className="space-y-3 rounded-lg border border-k-border p-3">
        <legend className="px-1 text-xs text-k-muted">Sitio web público</legend>
        <CampoCheck nombre="publicable" etiqueta="Mostrar como cliente en el sitio público" defecto={c?.publicable} />
        <CampoCheck nombre="destacado" etiqueta="Destacado en la portada" defecto={c?.destacado} />
        <CampoArea nombre="descripcionPublica" etiqueta="Descripción comercial pública" defecto={c?.descripcionPublica} filas={2} ayuda="Nunca se publican montos, credenciales ni notas internas." />
      </fieldset>
    </>
  );
}

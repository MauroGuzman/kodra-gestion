import type { BitacoraProyecto } from "@prisma/client";
import { Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, CampoArea, FormAccion } from "@/components/ui/Form";
import { TIPO_BITACORA } from "@/lib/etiquetas";
import { formatFechaHora } from "@/lib/fechas";
import { agregarNota } from "../../acciones";

const COLOR: Record<string, string> = {
  CAIDA: "badge-danger",
  RESTABLECIDO: "badge-ok",
  PAGO: "badge-ok",
  COBRO: "badge-info",
  PRESUPUESTO: "badge-warn",
  NOTA: "badge-mute",
};

export function SeccionBitacora({ proyectoId, items }: { proyectoId: string; items: BitacoraProyecto[] }) {
  return (
    <Seccion titulo="Bitácora del proyecto">
      <FormAccion action={agregarNota} resetAlExito className="mb-5 space-y-2">
        <input type="hidden" name="proyectoId" value={proyectoId} />
        <CampoArea nombre="nota" etiqueta="Agregar nota manual" filas={2} placeholder="Ej: el cliente pidió mover la entrega al viernes." />
        <div className="flex justify-end">
          <BotonEnviar className="btn-secondary btn-sm">Agregar nota</BotonEnviar>
        </div>
      </FormAccion>
      {items.length === 0 ? (
        <p className="text-sm text-k-muted">Sin registros todavía.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-k-border pl-5">
          {items.map((h) => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-k-brand" />
              <div className="flex flex-wrap items-center gap-2">
                <span className={COLOR[h.tipo] ?? "badge-mute"}>{TIPO_BITACORA[h.tipo]}</span>
                <span className="text-xs text-k-dim">
                  {formatFechaHora(h.createdAt)} · {h.autorNombre}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{h.mensaje}</p>
            </li>
          ))}
        </ol>
      )}
    </Seccion>
  );
}

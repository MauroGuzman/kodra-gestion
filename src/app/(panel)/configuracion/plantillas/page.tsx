import type { Metadata } from "next";
import type { PlantillaChecklist, PlantillaChecklistItem } from "@prisma/client";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoCheck, CampoSelect, FormAccion } from "@/components/ui/Form";
import { borrarPlantilla, guardarPlantilla } from "./acciones";

export const metadata: Metadata = { title: "Plantillas de checklist" };

const FASE = { INICIO: "Inicio del proyecto", ENTREGA: "Entrega del proyecto" } as const;

function Campos({ p }: { p?: PlantillaChecklist & { items: PlantillaChecklistItem[] } }) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Campo nombre="nombre" etiqueta="Nombre" defecto={p?.nombre} requerido />
      <CampoSelect nombre="fase" etiqueta="Fase" opciones={[{ valor: "INICIO", texto: FASE.INICIO }, { valor: "ENTREGA", texto: FASE.ENTREGA }]} defecto={p?.fase ?? "INICIO"} />
      <CampoCheck nombre="porDefecto" etiqueta="Aplicar automáticamente" defecto={p?.porDefecto ?? false} ayuda="Inicio: al crear un proyecto. Entrega: al pasarlo a Entregado o En mantenimiento." />
      <CampoArea nombre="items" etiqueta="Ítems (uno por línea)" filas={10} defecto={p?.items.map((i) => i.texto).join("\n")} requerido />
    </>
  );
}

export default async function PlantillasPage() {
  await requiereSocio();
  const plantillas = await prisma.plantillaChecklist.findMany({ include: { items: { orderBy: { orden: "asc" } }, _count: { select: { checklists: true } } }, orderBy: [{ fase: "asc" }, { nombre: "asc" }] });
  return (
    <Seccion
      titulo="Plantillas de checklist"
      acciones={
        <AbrirDialogo boton="+ Plantilla" titulo="Nueva plantilla" className="btn-secondary btn-sm" ancho="max-w-lg">
          <FormAccion action={guardarPlantilla}>
            <Campos />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      {plantillas.length === 0 ? (
        <p className="text-sm text-k-muted">Sin plantillas.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {plantillas.map((p) => (
            <div key={p.id} className="rounded-xl border border-k-border bg-k-bg2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{p.nombre}</p>
                  <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-k-muted">
                    <span className="badge">{FASE[p.fase]}</span>
                    {p.porDefecto && <span className="badge-ok">Por defecto</span>}
                    <span>
                      {p.items.length} ítems · usada en {p._count.checklists} proyecto(s)
                    </span>
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <AbrirDialogo boton="Editar" titulo="Editar plantilla" className="btn-ghost btn-sm" ancho="max-w-lg">
                    <FormAccion action={guardarPlantilla}>
                      <Campos p={p} />
                      <div className="flex justify-end">
                        <BotonEnviar>Guardar</BotonEnviar>
                      </div>
                    </FormAccion>
                  </AbrirDialogo>
                  <BotonConfirmar action={borrarPlantilla} campos={{ id: p.id }} titulo="Eliminar plantilla" mensaje={`¿Eliminar "${p.nombre}"? Los checklists ya aplicados se conservan.`} textoConfirmar="Eliminar">
                    Eliminar
                  </BotonConfirmar>
                </div>
              </div>
              <ol className="mt-3 list-decimal space-y-0.5 pl-5 text-sm text-k-muted">
                {p.items.map((i) => (
                  <li key={i.id}>{i.texto}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </Seccion>
  );
}

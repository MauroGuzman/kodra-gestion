import { prisma } from "@/lib/db";
import { Barra, Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonAccion, BotonConfirmar, BotonEnviar, Campo, CampoSelect, FormAccion } from "@/components/ui/Form";
import { formatFechaHora } from "@/lib/fechas";
import { agregarItem, borrarChecklist, borrarItem, crearChecklist, marcarItem } from "../../acciones-checklist";

const FASE = { INICIO: "Inicio", ENTREGA: "Entrega" } as const;

export async function SeccionChecklist({ proyectoId, socio }: { proyectoId: string; socio: boolean }) {
  const [checklists, plantillas] = await Promise.all([
    prisma.checklist.findMany({ where: { proyectoId }, include: { items: { orderBy: { orden: "asc" } } }, orderBy: [{ fase: "asc" }, { createdAt: "asc" }] }),
    prisma.plantillaChecklist.findMany({ orderBy: [{ fase: "asc" }, { nombre: "asc" }], select: { id: true, nombre: true, fase: true } }),
  ]);
  const autores = new Map(
    (await prisma.user.findMany({ where: { id: { in: checklists.flatMap((c) => c.items.map((i) => i.completadoPorId).filter((x): x is string => !!x)) } }, select: { id: true, nombre: true } })).map((u) => [u.id, u.nombre])
  );
  const total = checklists.reduce((a, c) => a + c.items.length, 0);
  const hechos = checklists.reduce((a, c) => a + c.items.filter((i) => i.completado).length, 0);

  return (
    <Seccion
      titulo={
        <span className="flex items-center gap-2">
          Checklists {total > 0 && <span className="num text-sm font-normal text-k-muted">{Math.round((hechos / total) * 100)} % general</span>}
        </span>
      }
      acciones={
        <AbrirDialogo boton="+ Checklist" titulo="Agregar checklist" className="btn-secondary btn-sm">
          <FormAccion action={crearChecklist}>
            <input type="hidden" name="proyectoId" value={proyectoId} />
            <CampoSelect nombre="plantillaId" etiqueta="Desde plantilla" vacio="— Checklist vacío —" opciones={plantillas.map((p) => ({ valor: p.id, texto: `${p.nombre} (${FASE[p.fase]})` }))} />
            <p className="text-xs text-k-dim">Si elegís “vacío”, completá nombre y fase:</p>
            <Campo nombre="nombre" etiqueta="Nombre" placeholder="Checklist de lanzamiento" />
            <CampoSelect nombre="fase" etiqueta="Fase" opciones={[{ valor: "INICIO", texto: "Inicio" }, { valor: "ENTREGA", texto: "Entrega" }]} />
            <div className="flex justify-end">
              <BotonEnviar>Agregar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      {checklists.length === 0 ? (
        <p className="text-sm text-k-muted">Sin checklists. Las plantillas por defecto se aplican al crear el proyecto (inicio) y al entregarlo (entrega).</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {checklists.map((cl) => {
            const h = cl.items.filter((i) => i.completado).length;
            const pct = cl.items.length ? (h / cl.items.length) * 100 : 0;
            return (
              <div key={cl.id} className="rounded-xl border border-k-border bg-k-bg2 p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{cl.nombre}</p>
                    <p className="text-xs text-k-dim">
                      Fase {FASE[cl.fase]} · <span className="num">{h}/{cl.items.length}</span>
                    </p>
                  </div>
                  <span className="num text-lg font-semibold text-k-mint">{Math.round(pct)} %</span>
                </div>
                <Barra valor={pct} className="mb-3" />
                <ul className="space-y-1">
                  {cl.items.map((i) => (
                    <li key={i.id} className="group flex items-start gap-2">
                      <BotonAccion action={marcarItem} campos={{ id: i.id, completado: i.completado ? "0" : "1" }} className="mt-0.5 shrink-0 rounded p-0.5" titulo={i.completado ? "Desmarcar" : "Marcar como hecho"}>
                        <span className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${i.completado ? "border-k-brand bg-k-brand text-black" : "border-k-dim"}`} aria-hidden>
                          {i.completado ? "✓" : ""}
                        </span>
                      </BotonAccion>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm ${i.completado ? "text-k-muted line-through" : ""}`}>{i.texto}</p>
                        {i.completado && i.completadoAt && (
                          <p className="text-[11px] text-k-dim">
                            {autores.get(i.completadoPorId ?? "") ?? "—"} · {formatFechaHora(i.completadoAt)}
                          </p>
                        )}
                      </div>
                      <BotonAccion action={borrarItem} campos={{ id: i.id }} className="shrink-0 px-1 text-xs text-k-dim opacity-60 hover:text-red-300 group-hover:opacity-100" titulo="Quitar ítem">
                        ✕
                      </BotonAccion>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <FormAccion action={agregarItem} className="flex flex-1 gap-2" resetAlExito mostrarExito={false}>
                    <input type="hidden" name="checklistId" value={cl.id} />
                    <input name="texto" className="input input-sm flex-1" placeholder="Nuevo ítem…" aria-label="Nuevo ítem" maxLength={300} />
                    <BotonEnviar className="btn-secondary btn-sm">Agregar</BotonEnviar>
                  </FormAccion>
                  {socio && (
                    <BotonConfirmar action={borrarChecklist} campos={{ id: cl.id }} titulo="Eliminar checklist" mensaje={`¿Eliminar el checklist "${cl.nombre}" con todos sus ítems?`} textoConfirmar="Eliminar" className="btn-ghost btn-sm">
                      Eliminar
                    </BotonConfirmar>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Seccion>
  );
}

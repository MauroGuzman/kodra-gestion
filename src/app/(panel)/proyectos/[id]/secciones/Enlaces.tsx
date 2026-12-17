import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { CamposEnlace, FilaEnlace } from "@/components/panel/Enlaces";
import { guardarEnlace } from "@/app/(panel)/enlaces/acciones";
import { TIPO_ENLACE } from "@/lib/etiquetas";

export async function SeccionEnlaces({ proyectoId }: { proyectoId: string }) {
  const enlaces = await prisma.enlace.findMany({ where: { proyectoId }, orderBy: [{ tipo: "asc" }, { titulo: "asc" }] });
  const grupos = (Object.keys(TIPO_ENLACE) as Array<keyof typeof TIPO_ENLACE>).map((t) => ({ t, items: enlaces.filter((e) => e.tipo === t) })).filter((g) => g.items.length);
  return (
    <Seccion
      titulo="Directorio de enlaces"
      acciones={
        <AbrirDialogo boton="+ Enlace" titulo="Nuevo enlace" className="btn-secondary btn-sm">
          <FormAccion action={guardarEnlace}>
            <CamposEnlace proyectoId={proyectoId} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      {grupos.length === 0 ? (
        <p className="text-sm text-k-muted">Sin enlaces. Agregá producción, staging, repositorio, hosting, diseño, documentación o analítica.</p>
      ) : (
        <div className="space-y-5">
          {grupos.map((g) => (
            <div key={g.t}>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-k-dim">{TIPO_ENLACE[g.t]}</h3>
              <ul className="divide-y divide-k-border">
                {g.items.map((e) => (
                  <FilaEnlace key={e.id} e={e} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Seccion>
  );
}

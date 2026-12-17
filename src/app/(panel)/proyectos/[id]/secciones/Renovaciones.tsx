import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { CamposRenovacion, ListaRenovaciones } from "@/components/panel/Servicios";
import { guardarRenovacion } from "@/app/(panel)/servicios/acciones";

export async function SeccionRenovaciones({ proyectoId }: { proyectoId: string }) {
  const [items, cfg] = await Promise.all([prisma.renovacion.findMany({ where: { proyectoId }, orderBy: [{ activa: "desc" }, { vencimiento: "asc" }] }), getConfig("alertas")]);
  return (
    <Seccion
      titulo="Renovaciones (dominio, hosting, SSL, licencias)"
      acciones={
        <AbrirDialogo boton="+ Renovación" titulo="Nueva renovación" className="btn-primary btn-sm">
          <FormAccion action={guardarRenovacion}>
            <CamposRenovacion proyectoId={proyectoId} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      <ListaRenovaciones items={items} diasAviso={cfg.diasRenovacion} />
    </Seccion>
  );
}

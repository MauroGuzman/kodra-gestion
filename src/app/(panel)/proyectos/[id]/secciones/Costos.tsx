import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { CamposCosto, ListaCostos } from "@/components/panel/Servicios";
import { guardarCosto } from "@/app/(panel)/servicios/acciones";
import { periodoActual } from "@/lib/fechas";

export async function SeccionCostos({ proyectoId }: { proyectoId: string }) {
  const costos = await prisma.costoServicio.findMany({ where: { proyectoId }, include: { consumos: { orderBy: { periodo: "desc" }, take: 12 } }, orderBy: [{ activo: "desc" }, { nombre: "asc" }] });
  return (
    <Seccion
      titulo="Costos de servicios trasladables"
      acciones={
        <AbrirDialogo boton="+ Costo" titulo="Nuevo costo de servicio" className="btn-primary btn-sm">
          <FormAccion action={guardarCosto}>
            <CamposCosto proyectoId={proyectoId} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      <ListaCostos costos={costos} periodo={periodoActual()} proyectoId={proyectoId} />
    </Seccion>
  );
}

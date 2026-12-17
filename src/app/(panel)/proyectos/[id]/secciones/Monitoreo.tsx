import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { CamposMonitor, ListaMonitores } from "@/components/panel/Monitores";
import { HistorialMonitoreo } from "@/components/panel/HistorialMonitoreo";
import { guardarMonitor } from "@/app/(panel)/monitoreo/acciones";

export async function SeccionMonitoreo({ proyectoId }: { proyectoId: string }) {
  const [monitores, cfg] = await Promise.all([prisma.monitor.findMany({ where: { proyectoId }, orderBy: { createdAt: "asc" } }), getConfig("monitoreo")]);
  return (
    <div className="space-y-5">
      <Seccion
        titulo="Monitores de disponibilidad"
        acciones={
          <AbrirDialogo boton="+ Monitor" titulo="Nuevo monitor" className="btn-secondary btn-sm">
            <FormAccion action={guardarMonitor}>
              <CamposMonitor proyectoId={proyectoId} umbral={cfg.umbralFallos} />
              <div className="flex justify-end">
                <BotonEnviar>Crear y chequear</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        }
      >
        {monitores.length === 0 ? (
          <p className="text-sm text-k-muted">Sin monitores. Creá uno para vigilar el sitio en producción y su certificado SSL.</p>
        ) : (
          <ListaMonitores monitores={monitores} umbral={cfg.umbralFallos} diasAlertaSsl={cfg.diasAlertaSsl} />
        )}
      </Seccion>
      {monitores.length > 0 && (
        <Seccion titulo="Historial">
          <HistorialMonitoreo monitorIds={monitores.map((m) => m.id)} mostrarMonitor={monitores.length > 1} />
        </Seccion>
      )}
    </div>
  );
}

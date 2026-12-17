import type { Metadata } from "next";
import { requierePanel } from "@/lib/auth/sesion";
import { filtroProyectosVisibles } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { getConfig } from "@/lib/config";
import { Encabezado, Kpi, Seccion, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { CamposMonitor, ListaMonitores } from "@/components/panel/Monitores";
import { HistorialMonitoreo } from "@/components/panel/HistorialMonitoreo";
import { guardarMonitor } from "./acciones";

export const metadata: Metadata = { title: "Monitoreo" };

export default async function MonitoreoPage() {
  const s = await requierePanel();
  const visibles = filtroProyectosVisibles(s);
  const [monitores, cfg, proyectos] = await Promise.all([
    prisma.monitor.findMany({ where: { proyecto: visibles }, include: { proyecto: { select: { id: true, nombre: true } } }, orderBy: [{ estado: "asc" }, { nombre: "asc" }] }),
    getConfig("monitoreo"),
    prisma.proyecto.findMany({ where: { ...visibles, estado: { not: "CERRADO" } }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);
  // Caídos primero, luego activos, luego pausados.
  const orden = (m: (typeof monitores)[number]) => (m.pausado ? 3 : m.estado === "CAIDO" ? 0 : m.estado === "SIN_DATOS" ? 1 : 2);
  monitores.sort((a, b) => orden(a) - orden(b));
  const activos = monitores.filter((m) => !m.pausado);
  const caidos = activos.filter((m) => m.estado === "CAIDO").length;
  const sslProx = activos.filter((m) => m.sslVenceAt && m.sslVenceAt.getTime() - Date.now() < cfg.diasAlertaSsl * 86400000).length;

  return (
    <>
      <Encabezado
        titulo="Monitoreo"
        subtitulo="Disponibilidad de las últimas 24 horas, latencia y vigencia de certificados SSL."
        acciones={
          proyectos.length > 0 && (
            <AbrirDialogo boton="+ Monitor" titulo="Nuevo monitor">
              <FormAccion action={guardarMonitor}>
                <CamposMonitor proyectos={proyectos.map((p) => ({ valor: p.id, texto: p.nombre }))} umbral={cfg.umbralFallos} />
                <div className="flex justify-end">
                  <BotonEnviar>Crear y chequear</BotonEnviar>
                </div>
              </FormAccion>
            </AbrirDialogo>
          )
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Monitores activos" valor={activos.length} detalle={`${monitores.length - activos.length} pausados`} />
        <Kpi etiqueta="Caídos ahora" valor={caidos} tono={caidos ? "danger" : "ok"} />
        <Kpi etiqueta="En línea" valor={activos.filter((m) => m.estado === "EN_LINEA").length} tono="ok" />
        <Kpi etiqueta="SSL por vencer" valor={sslProx} detalle={`Próximos ${cfg.diasAlertaSsl} días`} tono={sslProx ? "warn" : "normal"} />
      </div>
      {monitores.length === 0 ? (
        <Vacio titulo="Sin monitores" texto="Creá un monitor para cada sitio entregado. El sistema lo chequea según su frecuencia y avisa por email a los socios si se cae." />
      ) : (
        <div className="space-y-5">
          <ListaMonitores monitores={monitores} umbral={cfg.umbralFallos} diasAlertaSsl={cfg.diasAlertaSsl} />
          <Seccion titulo="Historial">
            <HistorialMonitoreo monitorIds={monitores.map((m) => m.id)} />
          </Seccion>
        </div>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { requiereSocio } from "@/lib/auth/sesion";
import { Encabezado } from "@/components/ui/Basicos";
import { BotonEnviar, FormAccion } from "@/components/ui/Form";
import { opcionesProyecto } from "@/modules/proyectos/opciones";
import { CamposProyecto } from "../CamposProyecto";
import { guardarProyecto } from "../acciones";

export const metadata: Metadata = { title: "Nuevo proyecto" };

export default async function NuevoProyecto({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const op = await opcionesProyecto();
  return (
    <>
      <Encabezado volver={{ href: "/proyectos", texto: "Proyectos" }} titulo="Nuevo proyecto" subtitulo="Se aplicarán automáticamente las plantillas de checklist por defecto." />
      <div className="card-pad max-w-3xl">
        {op.clientes.length === 0 ? (
          <p className="text-sm text-k-muted">
            Primero creá un cliente en <a className="link" href="/clientes">Clientes</a>.
          </p>
        ) : (
          <FormAccion action={guardarProyecto} irA={(e) => (e.datos?.id ? `/proyectos/${e.datos.id}` : undefined)}>
            <CamposProyecto {...op} clienteDefecto={sp.cliente} />
            <div className="flex justify-end">
              <BotonEnviar>Crear proyecto</BotonEnviar>
            </div>
          </FormAccion>
        )}
      </div>
    </>
  );
}

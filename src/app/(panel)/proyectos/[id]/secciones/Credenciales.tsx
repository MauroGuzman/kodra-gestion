import type { Credencial } from "@prisma/client";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, FormAccion } from "@/components/ui/Form";
import { borrarCredencial, guardarCredencial } from "../../acciones";

function Campos({ proyectoId, c }: { proyectoId: string; c?: Credencial }) {
  return (
    <>
      <input type="hidden" name="proyectoId" value={proyectoId} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="rounded-lg border border-k-warn/30 bg-k-warn/10 p-3 text-xs text-amber-200">
        Kodra nunca guarda contraseñas de terceros. Registrá sólo <b>dónde</b> está la clave en el gestor del equipo.
      </div>
      <Campo nombre="servicio" etiqueta="Servicio" defecto={c?.servicio} placeholder="cPanel, AWS, Google Analytics…" requerido />
      <Campo nombre="usuario" etiqueta="Usuario (opcional)" defecto={c?.usuario} />
      <Campo nombre="referencia" etiqueta="Ubicación en la bóveda" defecto={c?.referencia} placeholder="Bitwarden › Kodra › Cliente › cPanel" requerido />
      <Campo nombre="url" etiqueta="URL de acceso" tipo="url" defecto={c?.url} />
      <CampoArea nombre="notas" etiqueta="Notas" defecto={c?.notas} filas={2} />
    </>
  );
}

export function SeccionCredenciales({ proyectoId, credenciales }: { proyectoId: string; credenciales: Credencial[] }) {
  return (
    <Seccion
      titulo="Credenciales (referencias a la bóveda)"
      acciones={
        <AbrirDialogo boton="+ Referencia" titulo="Nueva referencia de credencial" className="btn-secondary btn-sm">
          <FormAccion action={guardarCredencial}>
            <Campos proyectoId={proyectoId} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      {credenciales.length === 0 ? (
        <p className="text-sm text-k-muted">Sin credenciales registradas.</p>
      ) : (
        <ul className="divide-y divide-k-border">
          {credenciales.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.servicio}</p>
                <p className="text-sm text-k-muted">
                  🔐 {c.referencia}
                  {c.usuario && <span className="text-k-dim"> · usuario: {c.usuario}</span>}
                </p>
                {c.url && (
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="link break-all text-xs">
                    {c.url}
                  </a>
                )}
              </div>
              <div className="flex gap-1.5">
                <AbrirDialogo boton="Editar" titulo="Editar referencia" className="btn-ghost btn-sm">
                  <FormAccion action={guardarCredencial}>
                    <Campos proyectoId={proyectoId} c={c} />
                    <div className="flex justify-end">
                      <BotonEnviar>Guardar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
                <BotonConfirmar action={borrarCredencial} campos={{ id: c.id }} titulo="Eliminar referencia" mensaje={`¿Eliminar la referencia a "${c.servicio}"?`} textoConfirmar="Eliminar">
                  Eliminar
                </BotonConfirmar>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

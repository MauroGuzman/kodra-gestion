import type { Enlace } from "@prisma/client";
import { AbrirDialogo, BotonAccion, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoSelect, FormAccion } from "@/components/ui/Form";
import { TIPO_ENLACE, opciones } from "@/lib/etiquetas";
import { borrarEnlace, guardarEnlace, refrescarFavicon } from "@/app/(panel)/enlaces/acciones";

export function CamposEnlace({ proyectoId, e, proyectos }: { proyectoId?: string; e?: Enlace; proyectos?: Array<{ valor: string; texto: string }> }) {
  return (
    <>
      {proyectoId ? <input type="hidden" name="proyectoId" value={proyectoId} /> : <CampoSelect nombre="proyectoId" etiqueta="Proyecto" opciones={proyectos ?? []} requerido />}
      {e && <input type="hidden" name="id" value={e.id} />}
      <CampoSelect nombre="tipo" etiqueta="Tipo" opciones={opciones(TIPO_ENLACE)} defecto={e?.tipo ?? "PRODUCCION"} />
      <Campo nombre="titulo" etiqueta="Título" defecto={e?.titulo} requerido placeholder="Sitio en producción, repo GitHub…" />
      <Campo nombre="url" etiqueta="URL" tipo="url" defecto={e?.url} requerido placeholder="https://" />
      <CampoArea nombre="notas" etiqueta="Notas" defecto={e?.notas} filas={2} />
      <p className="text-xs text-k-dim">El ícono del sitio se descarga automáticamente.</p>
    </>
  );
}

export function Favicon({ id }: { id: string | null }) {
  return id ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/api/assets/${id}`} alt="" width={20} height={20} className="h-5 w-5 shrink-0 rounded object-contain" />
  ) : (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-k-card2 text-[10px] text-k-dim">↗</span>
  );
}

export function FilaEnlace({ e, proyecto }: { e: Enlace; proyecto?: { id: string; nombre: string } }) {
  let host = e.url;
  try {
    host = new URL(e.url).hostname;
  } catch {
    /* url ya validada */
  }
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Favicon id={e.faviconId} />
        <div className="min-w-0">
          <a href={e.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-k-mint">
            {e.titulo}
          </a>
          <p className="truncate text-xs text-k-muted">
            <span className="badge mr-1.5">{TIPO_ENLACE[e.tipo]}</span>
            {host}
            {proyecto && (
              <>
                {" · "}
                <a href={`/proyectos/${proyecto.id}?s=enlaces`} className="link">
                  {proyecto.nombre}
                </a>
              </>
            )}
          </p>
          {e.notas && <p className="mt-1 text-xs text-k-dim">{e.notas}</p>}
        </div>
      </div>
      <div className="flex shrink-0 gap-1.5">
        {!e.faviconId && (
          <BotonAccion action={refrescarFavicon} campos={{ id: e.id }} className="btn-ghost btn-sm" titulo="Reintentar descarga del ícono">
            Ícono
          </BotonAccion>
        )}
        <AbrirDialogo boton="Editar" titulo="Editar enlace" className="btn-ghost btn-sm">
          <FormAccion action={guardarEnlace}>
            <CamposEnlace proyectoId={e.proyectoId} e={e} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
        <BotonConfirmar action={borrarEnlace} campos={{ id: e.id }} titulo="Eliminar enlace" mensaje={`¿Eliminar "${e.titulo}"?`} textoConfirmar="Eliminar">
          Eliminar
        </BotonConfirmar>
      </div>
    </li>
  );
}

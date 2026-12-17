import type { ServicioWeb } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoCheck, CampoSelect, FormAccion } from "@/components/ui/Form";
import { IconoServicio, ICONOS_SERVICIO } from "@/components/sitio/IconoServicio";
import { borrarServicio, guardarServicio } from "../acciones";

export const metadata = { title: "Servicios del sitio" };

function Campos({ s, orden }: { s?: ServicioWeb; orden: number }) {
  return (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Campo nombre="titulo" etiqueta="Título" defecto={s?.titulo} requerido />
      <CampoArea nombre="descripcion" etiqueta="Descripción" defecto={s?.descripcion} filas={3} requerido />
      <div className="grid grid-cols-2 gap-3">
        <CampoSelect nombre="icono" etiqueta="Ícono" opciones={ICONOS_SERVICIO.map((i) => ({ valor: i, texto: i }))} defecto={s?.icono ?? "code"} />
        <Campo nombre="orden" etiqueta="Orden" tipo="number" defecto={String(s?.orden ?? orden)} />
      </div>
      <CampoCheck nombre="publicado" etiqueta="Publicado" defecto={s?.publicado ?? true} />
    </>
  );
}

export default async function WebServicios() {
  const servicios = await prisma.servicioWeb.findMany({ orderBy: { orden: "asc" } });
  return (
    <Seccion
      titulo="Servicios / qué hacemos"
      acciones={
        <AbrirDialogo boton="+ Servicio" titulo="Nuevo servicio" className="btn-secondary btn-sm">
          <FormAccion action={guardarServicio}>
            <Campos orden={servicios.length} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      <ul className="divide-y divide-k-border">
        {servicios.map((s) => (
          <li key={s.id} className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-center ${s.publicado ? "" : "opacity-60"}`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-k-brand/10 text-k-mint">
              <IconoServicio nombre={s.icono} className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {s.titulo} {!s.publicado && <span className="badge ml-1">Oculto</span>}
              </p>
              <p className="text-sm text-k-muted">{s.descripcion}</p>
            </div>
            <div className="flex gap-1.5">
              <AbrirDialogo boton="Editar" titulo="Editar servicio" className="btn-ghost btn-sm">
                <FormAccion action={guardarServicio}>
                  <Campos s={s} orden={s.orden} />
                  <div className="flex justify-end">
                    <BotonEnviar>Guardar</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
              <BotonConfirmar action={borrarServicio} campos={{ id: s.id }} titulo="Eliminar servicio" mensaje={`¿Eliminar "${s.titulo}" del sitio?`} textoConfirmar="Eliminar">
                Eliminar
              </BotonConfirmar>
            </div>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

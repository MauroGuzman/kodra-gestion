import type { MiembroEquipo } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, Campo, CampoArea, CampoCheck, FormAccion } from "@/components/ui/Form";
import { LogoMini } from "@/components/panel/LogoMini";
import { borrarMiembro, guardarMiembro } from "../acciones";

export const metadata = { title: "Equipo del sitio" };

function Campos({ m, orden }: { m?: MiembroEquipo; orden: number }) {
  return (
    <>
      {m && <input type="hidden" name="id" value={m.id} />}
      <Campo nombre="nombre" etiqueta="Nombre" defecto={m?.nombre} requerido />
      <Campo nombre="rol" etiqueta="Rol" defecto={m?.rol} requerido placeholder="Socio · Desarrollo backend" />
      <CampoArea nombre="bio" etiqueta="Bio breve" defecto={m?.bio} filas={3} />
      <div>
        <label className="label" htmlFor="eq-foto">
          Foto (PNG, JPG o WebP, máx. 1,5 MB)
        </label>
        <input id="eq-foto" type="file" name="foto" accept="image/png,image/jpeg,image/webp" className="input" />
      </div>
      {m?.fotoId && <CampoCheck nombre="quitarFoto" etiqueta="Quitar la foto actual" />}
      <div className="grid grid-cols-2 gap-3">
        <Campo nombre="orden" etiqueta="Orden" tipo="number" defecto={String(m?.orden ?? orden)} />
        <div className="pt-6">
          <CampoCheck nombre="publicado" etiqueta="Publicado" defecto={m?.publicado ?? true} />
        </div>
      </div>
    </>
  );
}

export default async function WebEquipo() {
  const equipo = await prisma.miembroEquipo.findMany({ orderBy: [{ orden: "asc" }, { nombre: "asc" }] });
  return (
    <Seccion
      titulo="Equipo Kodra"
      acciones={
        <AbrirDialogo boton="+ Integrante" titulo="Nuevo integrante" className="btn-secondary btn-sm">
          <FormAccion action={guardarMiembro}>
            <Campos orden={equipo.length} />
            <div className="flex justify-end">
              <BotonEnviar>Guardar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      {equipo.length === 0 ? (
        <p className="text-sm text-k-muted">Sumá a los socios y colaboradores que querés mostrar en “Quiénes somos”.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {equipo.map((m) => (
            <li key={m.id} className={`rounded-xl border border-k-border bg-k-bg2 p-4 ${m.publicado ? "" : "opacity-60"}`}>
              <div className="flex items-center gap-3">
                <LogoMini assetId={m.fotoId} nombre={m.nombre} size={48} />
                <div className="min-w-0">
                  <p className="font-medium">{m.nombre}</p>
                  <p className="text-xs text-k-mint">{m.rol}</p>
                </div>
              </div>
              {m.bio && <p className="mt-2 text-xs text-k-muted">{m.bio}</p>}
              <div className="mt-3 flex gap-1.5">
                <AbrirDialogo boton="Editar" titulo="Editar integrante" className="btn-ghost btn-sm">
                  <FormAccion action={guardarMiembro}>
                    <Campos m={m} orden={m.orden} />
                    <div className="flex justify-end">
                      <BotonEnviar>Guardar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
                <BotonConfirmar action={borrarMiembro} campos={{ id: m.id }} titulo="Eliminar integrante" mensaje={`¿Quitar a ${m.nombre} del sitio?`} textoConfirmar="Eliminar">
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

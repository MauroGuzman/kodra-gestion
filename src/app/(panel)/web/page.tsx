import type { Metadata } from "next";
import { getConfig } from "@/lib/config";
import { Seccion } from "@/components/ui/Basicos";
import { BotonEnviar, Campo, CampoArea, FormAccion } from "@/components/ui/Form";
import { guardarTextosWeb } from "./acciones";

export const metadata: Metadata = { title: "Sitio web" };

export default async function WebTextos() {
  const w = await getConfig("web");
  return (
    <FormAccion action={guardarTextosWeb} className="space-y-5">
      <Seccion titulo="Textos institucionales">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo nombre="titulo" etiqueta="Nombre del sitio" defecto={w.titulo} requerido />
          <Campo nombre="eslogan" etiqueta="Eslogan (título de portada)" defecto={w.eslogan} requerido />
        </div>
        <div className="mt-4 space-y-4">
          <CampoArea nombre="subtitulo" etiqueta="Bajada de portada" defecto={w.subtitulo} filas={2} requerido />
          <CampoArea nombre="quienesSomos" etiqueta="Quiénes somos" defecto={w.quienesSomos} filas={6} requerido />
        </div>
      </Seccion>
      <Seccion titulo="Canales de contacto y redes">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo nombre="email" etiqueta="Email" tipo="email" defecto={w.email} />
          <Campo nombre="telefono" etiqueta="Teléfono" defecto={w.telefono} />
          <Campo nombre="whatsapp" etiqueta="WhatsApp (con código de país)" defecto={w.whatsapp} placeholder="+54 9 381 …" />
          <Campo nombre="ubicacion" etiqueta="Ubicación" defecto={w.ubicacion} />
          <Campo nombre="instagram" etiqueta="Instagram (URL)" tipo="url" defecto={w.instagram} />
          <Campo nombre="linkedin" etiqueta="LinkedIn (URL)" tipo="url" defecto={w.linkedin} />
          <Campo nombre="github" etiqueta="GitHub (URL)" tipo="url" defecto={w.github} />
          <Campo nombre="x" etiqueta="X / Twitter (URL)" tipo="url" defecto={w.x} />
        </div>
      </Seccion>
      <div className="flex justify-end">
        <BotonEnviar>Guardar y publicar</BotonEnviar>
      </div>
    </FormAccion>
  );
}

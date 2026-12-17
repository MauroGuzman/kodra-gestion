import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, Campo, CampoArea, CampoCheck, FormAccion } from "@/components/ui/Form";
import { LogoMini } from "@/components/panel/LogoMini";
import { ESTADO_PROYECTO } from "@/lib/etiquetas";
import { publicarCliente, publicarProyecto } from "../acciones";

export const metadata = { title: "Portfolio y clientes" };

export default async function WebPublicaciones() {
  const [proyectos, clientes] = await Promise.all([
    prisma.proyecto.findMany({ select: { id: true, nombre: true, estado: true, logoId: true, publicable: true, destacado: true, descripcionPublica: true, urlPublica: true, cliente: { select: { nombre: true } } }, orderBy: [{ publicable: "desc" }, { nombre: "asc" }] }),
    prisma.cliente.findMany({ where: { estado: { not: "POTENCIAL" } }, select: { id: true, nombre: true, logoId: true, publicable: true, destacado: true, descripcionPublica: true }, orderBy: [{ publicable: "desc" }, { nombre: "asc" }] }),
  ]);
  return (
    <div className="space-y-5">
      <p className="rounded-lg border border-k-border bg-k-bg2 px-3 py-2 text-xs text-k-muted">
        Sólo se muestran el nombre, el tipo, las tecnologías, la descripción comercial, la URL pública y el logo. Nunca montos, credenciales, notas internas ni propuestas en curso. El nombre del cliente aparece en un proyecto sólo si el cliente también está publicado.
      </p>
      <Seccion titulo={`Portfolio (${proyectos.filter((p) => p.publicable).length} publicados)`}>
        <ul className="divide-y divide-k-border">
          {proyectos.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <LogoMini assetId={p.logoId} nombre={p.nombre} size={36} />
                <div className="min-w-0">
                  <p className="font-medium">
                    {p.nombre}
                    {p.publicable && <span className="badge-ok ml-2">Publicado</span>}
                    {p.destacado && p.publicable && <span className="badge-info ml-1">Destacado</span>}
                  </p>
                  <p className="truncate text-xs text-k-muted">
                    {p.cliente.nombre} · {ESTADO_PROYECTO[p.estado]}
                    {p.descripcionPublica ? ` · ${p.descripcionPublica}` : ""}
                  </p>
                </div>
              </div>
              {p.estado === "PROPUESTA" ? (
                <span className="text-xs text-k-dim">Propuesta en curso: no publicable</span>
              ) : (
                <AbrirDialogo boton="Configurar" titulo={`Publicación · ${p.nombre}`} className="btn-ghost btn-sm">
                  <FormAccion action={publicarProyecto}>
                    <input type="hidden" name="id" value={p.id} />
                    <CampoCheck nombre="publicable" etiqueta="Mostrar en el portfolio" defecto={p.publicable} />
                    <CampoCheck nombre="destacado" etiqueta="Destacar en la portada" defecto={p.destacado} />
                    <CampoArea nombre="descripcionPublica" etiqueta="Descripción comercial pública" defecto={p.descripcionPublica} filas={4} />
                    <Campo nombre="urlPublica" etiqueta="URL pública (opcional)" tipo="url" defecto={p.urlPublica} />
                    <div className="flex justify-end">
                      <BotonEnviar>Guardar</BotonEnviar>
                    </div>
                  </FormAccion>
                </AbrirDialogo>
              )}
            </li>
          ))}
        </ul>
      </Seccion>
      <Seccion titulo={`Clientes (${clientes.filter((c) => c.publicable).length} publicados)`}>
        <ul className="divide-y divide-k-border">
          {clientes.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <LogoMini assetId={c.logoId} nombre={c.nombre} size={36} />
                <p className="font-medium">
                  {c.nombre}
                  {c.publicable && <span className="badge-ok ml-2">Publicado</span>}
                </p>
              </div>
              <AbrirDialogo boton="Configurar" titulo={`Publicación · ${c.nombre}`} className="btn-ghost btn-sm">
                <FormAccion action={publicarCliente}>
                  <input type="hidden" name="id" value={c.id} />
                  <CampoCheck nombre="publicable" etiqueta="Mostrar en la sección Clientes" defecto={c.publicable} />
                  <CampoCheck nombre="destacado" etiqueta="Mostrar primero" defecto={c.destacado} />
                  <CampoArea nombre="descripcionPublica" etiqueta="Descripción pública (opcional)" defecto={c.descripcionPublica} filas={3} />
                  <div className="flex justify-end">
                    <BotonEnviar>Guardar</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
            </li>
          ))}
        </ul>
      </Seccion>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requierePanel } from "@/lib/auth/sesion";
import { puedeVerProyecto } from "@/lib/acciones";
import { prisma } from "@/lib/db";
import { Encabezado, Semaforo } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonConfirmar, BotonEnviar, CampoSelect, FormAccion } from "@/components/ui/Form";
import { ESTADO_PROYECTO, claseEstadoProyecto, opciones } from "@/lib/etiquetas";
import { LogoMini } from "@/components/panel/LogoMini";
import { opcionesProyecto } from "@/modules/proyectos/opciones";
import { calcularSalud } from "@/modules/proyectos/salud";
import { CamposProyecto } from "../CamposProyecto";
import { borrarProyecto, guardarProyecto, moverProyecto } from "../acciones";
import { SeccionDatos } from "./secciones/Datos";
import { SeccionCredenciales } from "./secciones/Credenciales";
import { SeccionBitacora } from "./secciones/Bitacora";
import { SeccionEnlaces } from "./secciones/Enlaces";
import { SeccionChecklist } from "./secciones/Checklist";
import { SeccionMonitoreo } from "./secciones/Monitoreo";
import { SeccionCobros } from "./secciones/Cobros";
import { SeccionPlan } from "./secciones/Plan";
import { SeccionCambios } from "./secciones/Cambios";
import { SeccionCostos } from "./secciones/Costos";
import { SeccionRenovaciones } from "./secciones/Renovaciones";
import { SeccionAcceso } from "./secciones/Acceso";

export const metadata: Metadata = { title: "Ficha de proyecto" };

const SECCIONES = [
  { k: "datos", t: "Datos", socio: false },
  { k: "enlaces", t: "Enlaces", socio: false },
  { k: "credenciales", t: "Credenciales", socio: false },
  { k: "cobros", t: "Cobros", socio: true },
  { k: "plan", t: "Plan", socio: true },
  { k: "cambios", t: "Cambios", socio: true },
  { k: "costos", t: "Costos", socio: true },
  { k: "renovaciones", t: "Renovaciones", socio: true },
  { k: "monitoreo", t: "Monitoreo", socio: false },
  { k: "checklist", t: "Checklist", socio: false },
  { k: "bitacora", t: "Bitácora", socio: false },
  { k: "acceso", t: "Portal, SSO y API", socio: true },
] as const;

export default async function FichaProyecto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ s?: string }> }) {
  const s = await requierePanel();
  const { id } = await params;
  const sp = await searchParams;
  if (!(await puedeVerProyecto(s, id))) redirect("/sin-permiso");
  const socio = s.usuario.rol === "SOCIO";
  const p = await prisma.proyecto.findUnique({
    where: { id },
    include: {
      cliente: true,
      socioReferente: { select: { nombre: true, id: true } },
      colaboradores: { include: { user: { select: { nombre: true, id: true } } } },
    },
  });
  if (!p) notFound();
  const visibles = SECCIONES.filter((x) => socio || !x.socio);
  const sec = visibles.find((x) => x.k === sp.s)?.k ?? "datos";
  const salud = await calcularSalud([p.id]);
  const sal = salud.get(p.id)!;

  let contenido: React.ReactNode = null;
  switch (sec) {
    case "datos":
      contenido = <SeccionDatos p={p} socio={socio} />;
      break;
    case "credenciales":
      contenido = <SeccionCredenciales proyectoId={p.id} credenciales={await prisma.credencial.findMany({ where: { proyectoId: id }, orderBy: { servicio: "asc" } })} />;
      break;
    case "bitacora":
      contenido = <SeccionBitacora proyectoId={p.id} items={await prisma.bitacoraProyecto.findMany({ where: { proyectoId: id }, orderBy: { createdAt: "desc" }, take: 300 })} />;
      break;
    case "enlaces":
      contenido = <SeccionEnlaces proyectoId={p.id} />;
      break;
    case "checklist":
      contenido = <SeccionChecklist proyectoId={p.id} socio={socio} />;
      break;
    case "monitoreo":
      contenido = <SeccionMonitoreo proyectoId={p.id} />;
      break;
    case "cobros":
      contenido = <SeccionCobros proyecto={p} />;
      break;
    case "plan":
      contenido = <SeccionPlan proyectoId={p.id} />;
      break;
    case "cambios":
      contenido = <SeccionCambios proyectoId={p.id} />;
      break;
    case "costos":
      contenido = <SeccionCostos proyectoId={p.id} />;
      break;
    case "renovaciones":
      contenido = <SeccionRenovaciones proyectoId={p.id} />;
      break;
    case "acceso":
      contenido = <SeccionAcceso proyecto={p} />;
      break;
  }

  const op = socio ? await opcionesProyecto() : null;

  return (
    <>
      <Encabezado
        volver={{ href: "/proyectos", texto: "Proyectos" }}
        titulo={
          <span className="flex items-center gap-3">
            <LogoMini assetId={p.logoId} nombre={p.nombre} size={40} />
            <span className="min-w-0">{p.nombre}</span>
          </span>
        }
        subtitulo={
          <span className="flex flex-wrap items-center gap-2">
            <span className={claseEstadoProyecto(p.estado)}>{ESTADO_PROYECTO[p.estado]}</span>
            <span className="inline-flex items-center gap-1.5">
              <Semaforo color={sal.color} titulo={sal.motivos.join(" · ") || "Salud óptima"} />
              <span className="text-xs">{sal.motivos.length ? sal.motivos.join(" · ") : "Salud óptima"}</span>
            </span>
            {socio ? (
              <Link href={`/clientes/${p.clienteId}`} className="link text-sm">
                {p.cliente.nombre}
              </Link>
            ) : (
              <span>{p.cliente.nombre}</span>
            )}
          </span>
        }
        acciones={
          socio && op ? (
            <>
              <AbrirDialogo boton="Cambiar estado" titulo="Cambiar estado del proyecto" className="btn-secondary">
                <FormAccion action={moverProyecto}>
                  <input type="hidden" name="id" value={p.id} />
                  <CampoSelect nombre="estado" etiqueta="Nuevo estado" opciones={opciones(ESTADO_PROYECTO)} defecto={p.estado} />
                  <p className="text-xs text-k-dim">El cambio queda en la bitácora. Al pasar a Entregado se aplica el checklist de entrega por defecto.</p>
                  <div className="flex justify-end">
                    <BotonEnviar>Guardar</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
              <AbrirDialogo boton="Editar" titulo="Editar proyecto" className="btn-secondary" ancho="max-w-3xl">
                <FormAccion action={guardarProyecto}>
                  <CamposProyecto p={p} {...op} asignados={p.colaboradores.map((c) => c.user.id)} />
                  <div className="flex justify-end">
                    <BotonEnviar>Guardar cambios</BotonEnviar>
                  </div>
                </FormAccion>
              </AbrirDialogo>
              <BotonConfirmar
                action={borrarProyecto}
                campos={{ id: p.id }}
                titulo="Eliminar proyecto"
                mensaje="Sólo se pueden eliminar proyectos sin cobros, movimientos, presupuestos, planes, costos ni renovaciones. Si tiene historial, pasalo a Cerrado."
                textoConfirmar="Eliminar"
                className="btn-danger"
              >
                Eliminar
              </BotonConfirmar>
            </>
          ) : null
        }
      />
      <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-k-border bg-k-bg2 p-1" aria-label="Secciones del proyecto">
        {visibles.map((x) => (
          <Link key={x.k} href={`/proyectos/${p.id}?s=${x.k}`} className={x.k === sec ? "tab-active" : "tab"} scroll={false}>
            {x.t}
          </Link>
        ))}
      </nav>
      {contenido}
    </>
  );
}

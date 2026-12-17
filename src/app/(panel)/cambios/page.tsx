import type { Metadata } from "next";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, Tabs } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, Campo, CampoArea, CampoSelect, FormAccion } from "@/components/ui/Form";
import { ListaCambios } from "@/components/panel/ListaCambios";
import { ESTADO_CAMBIO } from "@/lib/etiquetas";
import { opcionesProyectosActivos } from "@/modules/cobros/consultas";
import { accionCrearPedido } from "./acciones";

export const metadata: Metadata = { title: "Presupuestos de cambios" };

export default async function CambiosPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const estado = sp.estado && sp.estado in ESTADO_CAMBIO ? (sp.estado as keyof typeof ESTADO_CAMBIO) : undefined;
  const [items, conteo, proyectos] = await Promise.all([
    prisma.pedidoCambio.findMany({
      where: estado ? { estado } : { estado: { in: ["PEDIDO", "PRESUPUESTADO", "APROBADO"] } },
      orderBy: { createdAt: "desc" },
      include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } },
    }),
    prisma.pedidoCambio.groupBy({ by: ["estado"], _count: true }),
    opcionesProyectosActivos(),
  ]);
  const n = (e: string) => conteo.find((c) => c.estado === e)?._count ?? 0;
  return (
    <>
      <Encabezado
        titulo="Presupuestos de cambios"
        subtitulo="Pedidos → presupuestado → aprobado o rechazado → entregado. Al aprobarse se genera el cobro."
        acciones={
          <AbrirDialogo boton="+ Pedido" titulo="Nuevo pedido de cambio">
            <FormAccion action={accionCrearPedido}>
              <CampoSelect nombre="proyectoId" etiqueta="Proyecto" opciones={proyectos} vacio="Elegí…" requerido />
              <Campo nombre="titulo" etiqueta="Título" requerido />
              <CampoArea nombre="descripcion" etiqueta="Descripción" requerido filas={4} />
              <div className="flex justify-end">
                <BotonEnviar>Registrar</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        }
      />
      <Tabs
        activo={estado ?? "abiertos"}
        items={[
          { valor: "abiertos", texto: "Abiertos", href: "/cambios", cantidad: n("PEDIDO") + n("PRESUPUESTADO") + n("APROBADO") },
          ...Object.entries(ESTADO_CAMBIO).map(([k, v]) => ({ valor: k, texto: v, href: `/cambios?estado=${k}`, cantidad: n(k) })),
        ]}
      />
      <ListaCambios items={items} />
    </>
  );
}

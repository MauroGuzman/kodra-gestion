import { prisma } from "@/lib/db";
import { Seccion } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, Campo, CampoArea, FormAccion } from "@/components/ui/Form";
import { ListaCambios } from "@/components/panel/ListaCambios";
import { accionCrearPedido } from "@/app/(panel)/cambios/acciones";

export async function SeccionCambios({ proyectoId }: { proyectoId: string }) {
  const items = await prisma.pedidoCambio.findMany({
    where: { proyectoId },
    orderBy: { createdAt: "desc" },
    include: { proyecto: { select: { id: true, nombre: true, cliente: { select: { nombre: true } } } } },
  });
  return (
    <Seccion
      titulo="Pedidos de cambio y presupuestos"
      acciones={
        <AbrirDialogo boton="+ Pedido" titulo="Nuevo pedido de cambio" className="btn-primary btn-sm">
          <FormAccion action={accionCrearPedido}>
            <input type="hidden" name="proyectoId" value={proyectoId} />
            <Campo nombre="titulo" etiqueta="Título" requerido />
            <CampoArea nombre="descripcion" etiqueta="Descripción" requerido filas={4} />
            <div className="flex justify-end">
              <BotonEnviar>Registrar</BotonEnviar>
            </div>
          </FormAccion>
        </AbrirDialogo>
      }
    >
      <ListaCambios items={items} mostrarProyecto={false} />
    </Seccion>
  );
}

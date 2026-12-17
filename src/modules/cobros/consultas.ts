import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { aISO, formatFecha, hoy } from "@/lib/fechas";
import { dec } from "@/lib/dinero";
import { TIPO_COBRO } from "@/lib/etiquetas";
import { enlaceRecordatorio } from "./whatsapp";
import type { FilaCobro } from "@/app/(panel)/cobros/TablaCobros";

export async function filasCobros(where: Prisma.CobroWhereInput, orderBy: Prisma.CobroOrderByWithRelationInput = { fechaVencimiento: "asc" }): Promise<FilaCobro[]> {
  const cobros = await prisma.cobro.findMany({ where, orderBy, include: { proyecto: { include: { cliente: true } } }, take: 1000 });
  const h = hoy();
  return Promise.all(
    cobros.map(async (c) => {
      const venc = aISO(c.fechaVencimiento)!;
      return {
        id: c.id,
        proyectoId: c.proyectoId,
        proyecto: c.proyecto.nombre,
        cliente: c.proyecto.cliente.nombre,
        clienteId: c.proyecto.clienteId,
        tipo: TIPO_COBRO[c.tipo],
        descripcion: c.descripcion,
        monto: c.monto.toFixed(2),
        pagado: c.montoPagado.toFixed(2),
        saldo: dec(c.monto).sub(dec(c.montoPagado)).toFixed(2),
        moneda: c.moneda,
        vencimiento: formatFecha(venc),
        vencimientoISO: venc,
        estado: c.estado,
        vencido: (c.estado === "PENDIENTE" || c.estado === "PARCIAL") && venc < h,
        wa: await enlaceRecordatorio(c),
        motivoAnulacion: c.motivoAnulacion,
      };
    })
  );
}

export async function opcionesCuentas() {
  const cuentas = await prisma.cuenta.findMany({ where: { activa: true }, orderBy: [{ tipo: "asc" }, { nombre: "asc" }] });
  return cuentas.map((c) => ({ valor: c.id, texto: c.nombre }));
}

export async function opcionesProyectosActivos() {
  const ps = await prisma.proyecto.findMany({ where: { estado: { not: "CERRADO" } }, orderBy: { nombre: "asc" }, include: { cliente: { select: { nombre: true } } } });
  return ps.map((p) => ({ valor: p.id, texto: `${p.nombre} · ${p.cliente.nombre}` }));
}

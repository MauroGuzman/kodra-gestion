import { prisma, type Tx } from "@/lib/db";
import { ErrorNegocio } from "@/lib/acciones";
import { nombrePeriodo, type ISODate } from "@/lib/fechas";

/** Un mes con liquidación cerrada no admite movimientos nuevos ni ediciones en esas fechas. */
export async function exigirPeriodoAbierto(fecha: ISODate, tx: Tx = prisma) {
  const periodo = fecha.slice(0, 7);
  const l = await tx.liquidacionMensual.findUnique({ where: { periodo } });
  if (l?.cerrada) throw new ErrorNegocio(`La liquidación de ${nombrePeriodo(periodo)} está cerrada. Reabrila desde "Socios y reparto" para registrar cambios en ese mes.`);
}

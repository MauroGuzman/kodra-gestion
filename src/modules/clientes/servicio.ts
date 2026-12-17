import type { EstadoCliente, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auditar, type Actor } from "@/lib/auditoria";
import { ErrorNegocio } from "@/lib/acciones";
import { dec, D, type Dec } from "@/lib/dinero";
import { aDate, hoy } from "@/lib/fechas";

export type DatosCliente = {
  nombre: string;
  razonSocial?: string;
  email?: string;
  telefono?: string;
  whatsapp?: string;
  cuit?: string;
  condicionIva?: string;
  domicilioFiscal?: string;
  notasInternas?: string;
  estado: EstadoCliente;
  publicable: boolean;
  destacado: boolean;
  descripcionPublica?: string;
};

export async function crearCliente(d: DatosCliente, logoId: string | null, actor: Actor) {
  const c = await prisma.cliente.create({ data: { ...d, logoId, creadoPorId: actor.id } });
  await auditar(actor, "cliente.crear", "Cliente", c.id, { nombre: c.nombre, estado: c.estado });
  return c;
}

export async function actualizarCliente(id: string, d: DatosCliente, logoId: string | null | undefined, actor: Actor) {
  const antes = await prisma.cliente.findUniqueOrThrow({ where: { id } });
  const c = await prisma.cliente.update({ where: { id }, data: { ...d, ...(logoId !== undefined ? { logoId } : {}) } });
  const cambios: Record<string, unknown> = {};
  for (const k of Object.keys(d) as (keyof DatosCliente)[]) if (antes[k] !== c[k]) cambios[k] = { de: antes[k], a: c[k] };
  await auditar(actor, "cliente.editar", "Cliente", id, cambios as Prisma.InputJsonValue);
  return c;
}

/** RF-CLI-04: no se puede eliminar un cliente con datos asociados; se explica el motivo. */
export async function motivosNoEliminar(id: string): Promise<string[]> {
  const [proyectos, cobros, movimientos, usuarios] = await Promise.all([
    prisma.proyecto.count({ where: { clienteId: id } }),
    prisma.cobro.count({ where: { proyecto: { clienteId: id } } }),
    prisma.movimientoFinanciero.count({ where: { proyecto: { clienteId: id } } }),
    prisma.user.count({ where: { clienteId: id } }),
  ]);
  const m: string[] = [];
  if (proyectos) m.push(`${proyectos} proyecto(s)`);
  if (cobros) m.push(`${cobros} cobro(s)`);
  if (movimientos) m.push(`${movimientos} movimiento(s) financiero(s)`);
  if (usuarios) m.push(`${usuarios} acceso(s) al portal`);
  return m;
}

export async function eliminarCliente(id: string, actor: Actor) {
  const m = await motivosNoEliminar(id);
  if (m.length)
    throw new ErrorNegocio(
      `No se puede eliminar el cliente porque tiene ${m.join(", ")} asociados. Para conservar la trazabilidad, marcalo como "Inactivo" en lugar de eliminarlo.`
    );
  const c = await prisma.cliente.delete({ where: { id } });
  await auditar(actor, "cliente.eliminar", "Cliente", id, { nombre: c.nombre });
}

/** Saldo pendiente por moneda de un conjunto de proyectos (cobros pendientes/parciales). */
export async function saldoPorMoneda(where: Prisma.CobroWhereInput) {
  const cobros = await prisma.cobro.findMany({
    where: { ...where, estado: { in: ["PENDIENTE", "PARCIAL"] } },
    select: { monto: true, montoPagado: true, moneda: true, fechaVencimiento: true },
  });
  const hoyD = aDate(hoy());
  const saldo: Record<"ARS" | "USD", Dec> = { ARS: new D(0), USD: new D(0) };
  const vencido: Record<"ARS" | "USD", Dec> = { ARS: new D(0), USD: new D(0) };
  let proximo: Date | null = null;
  for (const c of cobros) {
    const resto = dec(c.monto).sub(dec(c.montoPagado));
    saldo[c.moneda] = saldo[c.moneda].add(resto);
    if (c.fechaVencimiento < hoyD) vencido[c.moneda] = vencido[c.moneda].add(resto);
    else if (!proximo || c.fechaVencimiento < proximo) proximo = c.fechaVencimiento;
  }
  return { saldo, vencido, proximoVencimiento: proximo, cantidad: cobros.length };
}

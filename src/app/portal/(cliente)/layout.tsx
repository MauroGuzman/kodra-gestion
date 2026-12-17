import type { Metadata } from "next";
import { requierePortal } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { ShellPortal } from "@/components/portal/ShellPortal";
import { logoutPortal } from "../acciones";

export const metadata: Metadata = { title: { template: "%s · Portal Kodra", default: "Portal de clientes" } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requierePortal();
  const [cliente, pendientes] = await Promise.all([
    prisma.cliente.findUniqueOrThrow({ where: { id: s.usuario.clienteId! }, select: { nombre: true } }),
    prisma.pedidoCambio.count({ where: { estado: "PRESUPUESTADO", proyecto: { clienteId: s.usuario.clienteId! } } }),
  ]);
  return (
    <ShellPortal empresa={cliente.nombre} usuario={s.usuario.nombre} logout={logoutPortal} pendientes={pendientes}>
      {children}
    </ShellPortal>
  );
}

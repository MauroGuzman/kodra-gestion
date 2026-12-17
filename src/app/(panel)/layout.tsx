import { requierePanel } from "@/lib/auth/sesion";
import { Shell, type ItemNav } from "@/components/panel/Shell";
import { logout } from "../(auth)/acciones";
import { prisma } from "@/lib/db";
import { aDate, hoy } from "@/lib/fechas";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requierePanel();
  const socio = s.usuario.rol === "SOCIO";
  let vencidos = 0;
  let leadsNuevos = 0;
  if (socio) {
    [vencidos, leadsNuevos] = await Promise.all([
      prisma.cobro.count({ where: { estado: { in: ["PENDIENTE", "PARCIAL"] }, fechaVencimiento: { lt: aDate(hoy()) } } }),
      prisma.lead.count({ where: { estado: "NUEVA" } }),
    ]);
  }
  const nav: ItemNav[] = socio
    ? [
        { href: "/", texto: "Inicio", icono: "inicio", movil: true },
        { href: "/proyectos", texto: "Proyectos", icono: "proyectos", movil: true },
        { href: "/clientes", texto: "Clientes", icono: "clientes" },
        { href: "/cobros", texto: "Cobros", icono: "cobros", movil: true, badge: vencidos },
        { href: "/finanzas", texto: "Finanzas", icono: "finanzas", movil: true },
        { href: "/socios", texto: "Socios y reparto", icono: "socios" },
        { href: "/planes", texto: "Planes", icono: "renovaciones" },
        { href: "/cambios", texto: "Presupuestos", icono: "cambios" },
        { href: "/servicios", texto: "Costos y renovaciones", icono: "dolar" },
        { href: "/tareas", texto: "Tareas", icono: "tareas" },
        { href: "/monitoreo", texto: "Monitoreo", icono: "monitoreo" },
        { href: "/enlaces", texto: "Enlaces", icono: "enlaces" },
        { href: "/reportes", texto: "Reportes", icono: "reportes" },
        { href: "/web", texto: "Sitio web y leads", icono: "web", badge: leadsNuevos },
        { href: "/configuracion", texto: "Configuración", icono: "config" },
      ]
    : [
        { href: "/", texto: "Inicio", icono: "inicio", movil: true },
        { href: "/proyectos", texto: "Proyectos", icono: "proyectos", movil: true },
        { href: "/tareas", texto: "Tareas", icono: "tareas", movil: true },
        { href: "/monitoreo", texto: "Monitoreo", icono: "monitoreo", movil: true },
        { href: "/enlaces", texto: "Enlaces", icono: "enlaces" },
      ];
  return (
    <Shell nav={nav} usuario={{ nombre: s.usuario.nombre, rol: s.usuario.rol, color: s.usuario.color, socioNumero: s.usuario.socioNumero }} logout={logout}>
      {children}
    </Shell>
  );
}

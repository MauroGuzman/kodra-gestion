import { requiereSocio } from "@/lib/auth/sesion";
import { Encabezado } from "@/components/ui/Basicos";
import { SubNav } from "@/components/panel/SubNav";

export default async function ConfigLayout({ children }: { children: React.ReactNode }) {
  await requiereSocio();
  return (
    <>
      <Encabezado titulo="Configuración" subtitulo="Sociedad, usuarios, parámetros, plantillas, API y auditoría." />
      <SubNav
        items={[
          { href: "/configuracion", texto: "Sociedad" },
          { href: "/configuracion/usuarios", texto: "Usuarios" },
          { href: "/configuracion/parametros", texto: "Parámetros" },
          { href: "/configuracion/plantillas", texto: "Plantillas de checklist" },
          { href: "/configuracion/api", texto: "API de finanzas" },
          { href: "/configuracion/automatizacion", texto: "Procesos automáticos" },
          { href: "/configuracion/auditoria", texto: "Auditoría" },
        ]}
      />
      {children}
    </>
  );
}

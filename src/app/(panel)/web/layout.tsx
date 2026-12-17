import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { Encabezado } from "@/components/ui/Basicos";
import { SubNav } from "@/components/panel/SubNav";

export default async function WebLayout({ children }: { children: React.ReactNode }) {
  await requiereSocio();
  const nuevos = await prisma.lead.count({ where: { estado: "NUEVA" } });
  return (
    <>
      <Encabezado
        titulo="Sitio web y leads"
        subtitulo={
          <>
            Contenido del sitio público ({" "}
            <a href={env.publicSiteUrl} target="_blank" rel="noopener noreferrer" className="link">
              {env.publicSiteUrl.replace(/^https?:\/\//, "")}
            </a>{" "}
            ) y consultas recibidas.
          </>
        }
      />
      <SubNav
        items={[
          { href: "/web", texto: "Textos y contacto" },
          { href: "/web/publicaciones", texto: "Portfolio y clientes" },
          { href: "/web/servicios", texto: "Servicios" },
          { href: "/web/equipo", texto: "Equipo" },
          { href: "/web/vista-previa", texto: "Vista previa" },
          { href: "/web/leads", texto: nuevos ? `Leads (${nuevos} nuevas)` : "Leads" },
        ]}
      />
      {children}
    </>
  );
}

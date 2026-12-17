import type { Metadata } from "next";
import { GrillaPortfolio, Llamado, Titulo } from "@/components/sitio/Bloques";
import { basePublica, datosSitio } from "@/modules/web/publico";

export const metadata: Metadata = { title: "Portfolio" };
export const dynamic = "force-dynamic";

export default async function Portfolio() {
  const [d, base] = await Promise.all([datosSitio(), basePublica()]);
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <Titulo eyebrow="Portfolio" titulo="Nuestros trabajos" texto="Una selección de proyectos desarrollados por Kodra." />
        <GrillaPortfolio proyectos={d.proyectos} />
      </section>
      <Llamado base={base} />
    </>
  );
}

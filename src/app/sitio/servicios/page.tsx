import type { Metadata } from "next";
import { GrillaServicios, Llamado, Titulo } from "@/components/sitio/Bloques";
import { basePublica, datosSitio } from "@/modules/web/publico";

export const metadata: Metadata = { title: "Servicios" };
export const dynamic = "force-dynamic";

export default async function Servicios() {
  const [d, base] = await Promise.all([datosSitio(), basePublica()]);
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <Titulo eyebrow="Servicios" titulo="Qué hacemos" texto="Acompañamos todo el ciclo: análisis, diseño, desarrollo, puesta en producción y mantenimiento." />
        <GrillaServicios servicios={d.servicios} />
      </section>
      <Llamado base={base} />
    </>
  );
}

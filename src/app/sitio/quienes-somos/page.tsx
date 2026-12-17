import type { Metadata } from "next";
import { GrillaEquipo, Llamado, Titulo } from "@/components/sitio/Bloques";
import { Revelar } from "@/components/sitio/Revelar";
import { basePublica, datosSitio } from "@/modules/web/publico";

export const metadata: Metadata = { title: "Quiénes somos" };
export const dynamic = "force-dynamic";

export default async function QuienesSomos() {
  const [d, base] = await Promise.all([datosSitio(), basePublica()]);
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <Titulo eyebrow="Quiénes somos" titulo={`Somos ${d.web.titulo}`} />
        <Revelar>
          <p className="max-w-3xl whitespace-pre-line text-lg leading-relaxed text-k-muted">{d.web.quienesSomos}</p>
        </Revelar>
      </section>
      {d.equipo.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-8">
          <Titulo eyebrow="Equipo" titulo="Las personas detrás de cada proyecto" />
          <GrillaEquipo equipo={d.equipo} />
        </section>
      )}
      <Llamado base={base} />
    </>
  );
}

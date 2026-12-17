import Link from "next/link";
import { KodraMark } from "@/components/Logo";
import { Revelar } from "@/components/sitio/Revelar";
import { GrillaClientes, GrillaPortfolio, GrillaServicios, Llamado, Titulo } from "@/components/sitio/Bloques";
import { basePublica, datosSitio } from "@/modules/web/publico";

export const dynamic = "force-dynamic";

export default async function Portada() {
  const [d, base] = await Promise.all([datosSitio(), basePublica()]);
  const destacados = d.proyectos.filter((p) => p.destacado).slice(0, 6);
  const portfolio = destacados.length ? destacados : d.proyectos.slice(0, 6);
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.18),transparent_60%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:py-28 lg:grid-cols-[1.4fr_1fr]">
          <Revelar>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-k-brand/30 bg-k-brand/10 px-3 py-1 text-xs text-k-mint">Estudio de desarrollo de software</p>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">{d.web.eslogan}</h1>
            <p className="mt-5 max-w-xl text-lg text-k-muted">{d.web.subtitulo}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`${base}/contacto`} className="btn-primary px-5 py-2.5">
                Contanos tu proyecto
              </Link>
              <Link href={`${base}/portfolio`} className="btn-secondary px-5 py-2.5">
                Ver trabajos
              </Link>
            </div>
          </Revelar>
          <Revelar retraso={150} className="hidden justify-center lg:flex">
            <div className="motion-safe:animate-[flotar_6s_ease-in-out_infinite]">
              <KodraMark size={280} />
            </div>
          </Revelar>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <Titulo eyebrow="Qué hacemos" titulo="Del primer boceto a producción, y después también" texto="Diseñamos, desarrollamos y mantenemos productos digitales con foco en resultados." />
        <GrillaServicios servicios={d.servicios} />
      </section>

      {portfolio.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-16">
          <Titulo eyebrow="Portfolio" titulo="Proyectos que nos enorgullecen" />
          <GrillaPortfolio proyectos={portfolio} />
          <div className="mt-8">
            <Link href={`${base}/portfolio`} className="text-sm text-k-mint hover:underline">
              Ver todo el portfolio →
            </Link>
          </div>
        </section>
      )}

      {d.clientes.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-16">
          <Titulo eyebrow="Clientes" titulo="Empresas que confían en Kodra" />
          <GrillaClientes clientes={d.clientes.slice(0, 10)} />
        </section>
      )}

      <Llamado base={base} />
    </>
  );
}

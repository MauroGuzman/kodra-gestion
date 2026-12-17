import { env } from "@/lib/env";

export const metadata = { title: "Vista previa del sitio" };

const PAGINAS = [
  { p: "", t: "Portada" },
  { p: "/quienes-somos", t: "Quiénes somos" },
  { p: "/servicios", t: "Servicios" },
  { p: "/portfolio", t: "Portfolio" },
  { p: "/clientes", t: "Clientes" },
  { p: "/contacto", t: "Contacto" },
];

export default async function VistaPrevia({ searchParams }: { searchParams: Promise<{ p?: string; ancho?: string }> }) {
  const sp = await searchParams;
  const pag = PAGINAS.find((x) => x.p === sp.p) ?? PAGINAS[0];
  const movil = sp.ancho === "movil";
  const q = (extra: Record<string, string>) => `?${new URLSearchParams({ ...(pag.p ? { p: pag.p } : {}), ...(movil ? { ancho: "movil" } : {}), ...extra })}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {PAGINAS.map((x) => (
          <a key={x.t} href={`?${new URLSearchParams({ ...(x.p ? { p: x.p } : {}), ...(movil ? { ancho: "movil" } : {}) })}`} className={x.p === pag.p ? "tab-active" : "tab"}>
            {x.t}
          </a>
        ))}
        <span className="mx-2 h-5 w-px bg-k-border" />
        <a href={q({ ancho: movil ? "" : "movil" }).replace(/ancho=&?/, "")} className="btn-ghost btn-sm">
          {movil ? "Escritorio" : "Celular"}
        </a>
        <a href={`${env.publicSiteUrl}${pag.p}`} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm ml-auto">
          Abrir sitio público ↗
        </a>
      </div>
      <div className="flex justify-center rounded-xl border border-k-border bg-k-bg2 p-2">
        <iframe title="Vista previa del sitio público" src={`/sitio${pag.p}`} className="h-[75vh] w-full rounded-lg bg-k-bg" style={{ maxWidth: movil ? 390 : "100%" }} />
      </div>
      <p className="text-xs text-k-dim">La vista previa se sirve desde el dominio de gestión, que nunca se indexa en buscadores.</p>
    </div>
  );
}

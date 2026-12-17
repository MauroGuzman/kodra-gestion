import type { Metadata } from "next";
import Link from "next/link";
import { KodraLogo } from "@/components/Logo";
import { getConfig } from "@/lib/config";
import { env } from "@/lib/env";
import { basePublica } from "@/modules/web/publico";

export async function generateMetadata(): Promise<Metadata> {
  const web = await getConfig("web");
  return {
    title: { default: `${web.titulo} · ${web.eslogan}`, template: `%s · ${web.titulo}` },
    description: web.subtitulo,
    metadataBase: new URL(env.publicSiteUrl),
    openGraph: { title: web.titulo, description: web.subtitulo, type: "website", locale: "es_AR" },
    robots: { index: true, follow: true },
    manifest: null,
  };
}

const NAV = [
  { href: "/", texto: "Inicio" },
  { href: "/quienes-somos", texto: "Quiénes somos" },
  { href: "/servicios", texto: "Servicios" },
  { href: "/portfolio", texto: "Portfolio" },
  { href: "/clientes", texto: "Clientes" },
];

const REDES: Array<{ k: "instagram" | "linkedin" | "github" | "x"; t: string }> = [
  { k: "instagram", t: "Instagram" },
  { k: "linkedin", t: "LinkedIn" },
  { k: "github", t: "GitHub" },
  { k: "x", t: "X" },
];

export default async function SitioLayout({ children }: { children: React.ReactNode }) {
  const [web, base] = await Promise.all([getConfig("web"), basePublica()]);
  const href = (h: string) => (base ? (h === "/" ? base : `${base}${h}`) : h);
  const wa = web.whatsapp.replace(/\D/g, "");
  return (
    <div className="flex min-h-dvh flex-col bg-k-bg">
      {base && (
        <div className="bg-k-warn/15 px-4 py-1.5 text-center text-xs text-amber-200">
          Vista previa del sitio público · <Link href="/web" className="underline">volver al panel</Link>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-k-border/60 bg-k-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Link href={href("/")} aria-label={`${web.titulo} · inicio`}>
            <KodraLogo size={30} />
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Principal">
            {NAV.map((n) => (
              <Link key={n.href} href={href(n.href)} className="rounded-lg px-3 py-2 text-sm text-k-muted transition hover:text-k-text">
                {n.texto}
              </Link>
            ))}
            <Link href={href("/contacto")} className="btn-primary ml-2">
              Contacto
            </Link>
          </nav>
          <details className="relative md:hidden">
            <summary className="btn-secondary btn-sm list-none" aria-label="Abrir menú">
              Menú
            </summary>
            <nav className="absolute right-0 mt-2 flex w-56 flex-col rounded-xl border border-k-border bg-k-card p-2 shadow-2xl" aria-label="Principal (móvil)">
              {[...NAV, { href: "/contacto", texto: "Contacto" }].map((n) => (
                <Link key={n.href} href={href(n.href)} className="rounded-lg px-3 py-2 text-sm hover:bg-k-card2">
                  {n.texto}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-k-border bg-k-bg2">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
          <div>
            <KodraLogo size={28} />
            <p className="mt-3 text-sm text-k-muted">{web.eslogan}</p>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-semibold">Contacto</p>
            <ul className="space-y-1 text-k-muted">
              {web.email && (
                <li>
                  <a href={`mailto:${web.email}`} className="hover:text-k-text">
                    {web.email}
                  </a>
                </li>
              )}
              {web.telefono && (
                <li>
                  <a href={`tel:${web.telefono.replace(/\s/g, "")}`} className="hover:text-k-text">
                    {web.telefono}
                  </a>
                </li>
              )}
              {wa && (
                <li>
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="hover:text-k-text">
                    WhatsApp
                  </a>
                </li>
              )}
              {web.ubicacion && <li>{web.ubicacion}</li>}
            </ul>
          </div>
          <div className="text-sm">
            <p className="mb-2 font-semibold">Redes</p>
            <ul className="flex flex-wrap gap-3 text-k-muted">
              {REDES.filter((r) => web[r.k]).map((r) => (
                <li key={r.k}>
                  <a href={web[r.k]} target="_blank" rel="noopener noreferrer" className="hover:text-k-mint">
                    {r.t}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="pb-6 text-center text-xs text-k-dim">
          © {new Date().getFullYear()} {web.titulo}. Todos los derechos reservados.
        </p>
      </footer>
    </div>
  );
}

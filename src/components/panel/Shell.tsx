"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { KodraLogo } from "../Logo";
import { Icono } from "../Icono";
import { Buscador } from "./Buscador";

export type ItemNav = { href: string; texto: string; icono: string; movil?: boolean; badge?: number };

export function Shell({
  nav,
  usuario,
  children,
  logout,
}: {
  nav: ItemNav[];
  usuario: { nombre: string; rol: string; color: string; socioNumero: number | null };
  children: ReactNode;
  logout: () => Promise<void>;
}) {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const activo = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const movil = nav.filter((n) => n.movil).slice(0, 4);

  const Lista = ({ onNav }: { onNav?: () => void }) => (
    <nav className="flex flex-col gap-0.5" aria-label="Principal">
      {nav.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          onClick={onNav}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
            activo(n.href) ? "bg-k-card2 text-k-text shadow-[inset_2px_0_0_#1CE09A]" : "text-k-muted hover:bg-k-card2/60 hover:text-k-text"
          }`}
        >
          <Icono nombre={n.icono} className={`h-[18px] w-[18px] ${activo(n.href) ? "text-k-mint" : ""}`} />
          <span className="flex-1">{n.texto}</span>
          {!!n.badge && <span className="num rounded-full bg-k-danger/20 px-1.5 text-[11px] text-red-300">{n.badge}</span>}
        </Link>
      ))}
    </nav>
  );

  const PieUsuario = () => (
    <div className="flex items-center gap-3 border-t border-k-border p-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-k-bg" style={{ background: usuario.color }}>
        {usuario.nombre.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{usuario.nombre}</p>
        <p className="truncate text-xs text-k-dim">{usuario.rol === "SOCIO" ? `Socio administrador${usuario.socioNumero ? ` · ${usuario.socioNumero}` : ""}` : "Colaborador"}</p>
      </div>
      <Link href="/cuenta" className="btn-ghost btn-sm" title="Mi cuenta" aria-label="Mi cuenta">
        <Icono nombre="usuario" />
      </Link>
      <form action={logout}>
        <button className="btn-ghost btn-sm" title="Cerrar sesión" aria-label="Cerrar sesión">
          <Icono nombre="salir" />
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Barra lateral (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-k-border bg-k-bg2 lg:flex">
        <div className="flex h-16 items-center px-5">
          <Link href="/" aria-label="Inicio">
            <KodraLogo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <Lista />
        </div>
        <PieUsuario />
      </aside>

      {/* Barra superior */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-k-border bg-k-bg/85 px-4 backdrop-blur lg:h-16 lg:px-8">
        <Link href="/" className="lg:hidden" aria-label="Inicio">
          <KodraLogo size={26} texto={false} />
        </Link>
        <div className="flex-1">
          <Buscador />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-5 lg:px-8 lg:pb-10">{children}</main>

      {/* Navegación inferior (móvil) — RF-GEN-02 */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-k-border bg-k-bg2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Navegación inferior">
        <div className="grid grid-cols-5">
          {movil.map((n) => (
            <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${activo(n.href) ? "text-k-mint" : "text-k-muted"}`}>
              <Icono nombre={n.icono} className="h-5 w-5" />
              {n.texto}
            </Link>
          ))}
          <button type="button" onClick={() => setMenu(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-k-muted">
            <Icono nombre="menu" className="h-5 w-5" />
            Más
          </button>
        </div>
      </nav>

      {menu && (
        <div className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setMenu(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-k-border bg-k-bg2" onClick={(e) => e.stopPropagation()}>
            <div className="p-3">
              <Lista onNav={() => setMenu(false)} />
            </div>
            <PieUsuario />
          </div>
        </div>
      )}
    </div>
  );
}

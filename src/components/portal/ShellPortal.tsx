"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { KodraLogo } from "../Logo";
import { Icono } from "../Icono";

const NAV = [
  { href: "/portal", texto: "Inicio", icono: "inicio" },
  { href: "/portal/pagos", texto: "Pagos y recibos", icono: "cobros" },
  { href: "/portal/solicitudes", texto: "Solicitudes", icono: "cambios" },
  { href: "/portal/cuenta", texto: "Mi cuenta", icono: "usuario" },
];

export function ShellPortal({ empresa, usuario, children, logout, pendientes }: { empresa: string; usuario: string; children: ReactNode; logout: () => Promise<void>; pendientes: number }) {
  const path = usePathname();
  const activo = (h: string) => (h === "/portal" ? path === "/portal" || path.startsWith("/portal/proyectos") : path.startsWith(h));
  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-k-border bg-k-bg/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link href="/portal" className="flex items-center gap-2">
            <KodraLogo size={26} />
            <span className="hidden text-xs text-k-dim sm:inline">· clientes</span>
          </Link>
          <nav className="ml-4 hidden gap-1 md:flex" aria-label="Portal">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={activo(n.href) ? "tab-active" : "tab"}>
                {n.texto}
                {n.href === "/portal/solicitudes" && pendientes > 0 && <span className="num ml-1.5 rounded-full bg-k-warn/20 px-1.5 text-[11px] text-amber-300">{pendientes}</span>}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-medium">{empresa}</p>
              <p className="truncate text-xs text-k-dim">{usuario}</p>
            </div>
            <form action={logout}>
              <button className="btn-ghost btn-sm" aria-label="Cerrar sesión" title="Cerrar sesión">
                <Icono nombre="salir" />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-k-border bg-k-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Portal (móvil)">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={`relative flex flex-col items-center gap-0.5 py-2 text-[10px] ${activo(n.href) ? "text-k-mint" : "text-k-muted"}`}>
            <Icono nombre={n.icono} className="h-5 w-5" />
            {n.texto.split(" ")[0]}
            {n.href === "/portal/solicitudes" && pendientes > 0 && <span className="absolute right-[28%] top-1 h-2 w-2 rounded-full bg-amber-400" />}
          </Link>
        ))}
      </nav>
    </div>
  );
}

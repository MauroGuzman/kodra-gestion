import Link from "next/link";
import type { ReactNode } from "react";
import { Icono } from "../Icono";

export function Encabezado({ titulo, subtitulo, acciones, volver }: { titulo: ReactNode; subtitulo?: ReactNode; acciones?: ReactNode; volver?: { href: string; texto: string } }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {volver && (
          <Link href={volver.href} className="mb-1 inline-flex items-center gap-1 text-xs text-k-muted hover:text-k-text">
            <Icono nombre="izq" className="h-3.5 w-3.5" /> {volver.texto}
          </Link>
        )}
        <h1 className="h1 break-words">{titulo}</h1>
        {subtitulo && <div className="mt-1 text-sm text-k-muted">{subtitulo}</div>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto?: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-k-border px-6 py-10 text-center">
      <p className="text-sm font-medium">{titulo}</p>
      {texto && <p className="max-w-md text-sm text-k-muted">{texto}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}

export function Kpi({ etiqueta, valor, detalle, tono = "normal", href }: { etiqueta: string; valor: ReactNode; detalle?: ReactNode; tono?: "normal" | "ok" | "warn" | "danger"; href?: string }) {
  const color = { normal: "text-k-text", ok: "text-k-mint", warn: "text-amber-300", danger: "text-red-300" }[tono];
  const inner = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-k-dim">{etiqueta}</p>
      <p className={`num mt-1.5 text-xl font-semibold sm:text-2xl ${color}`}>{valor}</p>
      {detalle && <div className="mt-1 text-xs text-k-muted">{detalle}</div>}
    </>
  );
  return href ? (
    <Link href={href} className="card-pad block transition hover:border-k-dim">
      {inner}
    </Link>
  ) : (
    <div className="card-pad">{inner}</div>
  );
}

export function Seccion({ titulo, acciones, children, className = "" }: { titulo: ReactNode; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-k-border px-4 py-3 sm:px-5">
        <h2 className="h2">{titulo}</h2>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** Contenedor de tabla con scroll interno (evita scroll horizontal de la página). */
export function TablaWrap({ children }: { children: ReactNode }) {
  return <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">{children}</div>;
}

export function Tabs({ items, activo }: { items: Array<{ href: string; texto: string; valor: string; cantidad?: number }>; activo: string }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-k-border bg-k-bg2 p-1">
      {items.map((t) => (
        <Link key={t.valor} href={t.href} className={t.valor === activo ? "tab-active" : "tab"} scroll={false}>
          {t.texto}
          {t.cantidad !== undefined && <span className="num ml-1.5 text-xs text-k-dim">{t.cantidad}</span>}
        </Link>
      ))}
    </div>
  );
}

export function Semaforo({ color, titulo }: { color: "verde" | "amarillo" | "rojo"; titulo?: string }) {
  const c = { verde: "bg-k-brand shadow-[0_0_8px_#10B981]", amarillo: "bg-k-warn shadow-[0_0_8px_#F59E0B]", rojo: "bg-k-danger shadow-[0_0_8px_#EF4444]" }[color];
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${c}`} title={titulo} aria-label={titulo} />;
}

export function Barra({ valor, className = "" }: { valor: number; className?: string }) {
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-k-card2 ${className}`} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-k-brand to-k-mint" style={{ width: `${v}%` }} />
    </div>
  );
}

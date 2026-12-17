"use client";
/** Buscador global con atajo Ctrl/⌘+K (RF-BUS-01). */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icono } from "../Icono";

type Resultado = { tipo: string; titulo: string; detalle?: string; href: string };

const ATAJOS: Resultado[] = [
  { tipo: "Ir a", titulo: "Inicio", href: "/" },
  { tipo: "Ir a", titulo: "Proyectos (tablero)", href: "/proyectos" },
  { tipo: "Ir a", titulo: "Clientes", href: "/clientes" },
  { tipo: "Ir a", titulo: "Cobros", href: "/cobros" },
  { tipo: "Ir a", titulo: "Finanzas del mes", href: "/finanzas" },
  { tipo: "Ir a", titulo: "Liquidación de socios", href: "/socios" },
  { tipo: "Ir a", titulo: "Tareas de la semana", href: "/tareas" },
  { tipo: "Ir a", titulo: "Monitoreo", href: "/monitoreo" },
  { tipo: "Ir a", titulo: "Enlaces", href: "/enlaces" },
  { tipo: "Ir a", titulo: "Presupuestos de cambios", href: "/cambios" },
  { tipo: "Ir a", titulo: "Reportes", href: "/reportes" },
  { tipo: "Ir a", titulo: "Consultas y leads", href: "/web/leads" },
  { tipo: "Ir a", titulo: "Configuración", href: "/configuracion" },
];

export function Buscador() {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Resultado[]>([]);
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAbierto(true);
      }
      if (e.key === "/" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        setAbierto(true);
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  useEffect(() => {
    if (abierto) setTimeout(() => input.current?.focus(), 10);
    else {
      setQ("");
      setRes([]);
    }
  }, [abierto]);

  useEffect(() => {
    setSel(0);
    if (q.trim().length < 2) {
      setRes(ATAJOS.filter((a) => a.titulo.toLowerCase().includes(q.trim().toLowerCase())));
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/buscar?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { resultados: [] }))
        .then((d) => setRes([...ATAJOS.filter((a) => a.titulo.toLowerCase().includes(q.trim().toLowerCase())), ...(d.resultados ?? [])]))
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const ir = (r: Resultado) => {
    setAbierto(false);
    if (/^https?:\/\//.test(r.href)) window.open(r.href, "_blank", "noopener,noreferrer");
    else router.push(r.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex w-full max-w-md items-center gap-2 rounded-lg border border-k-border bg-k-card px-3 py-2 text-sm text-k-dim hover:border-k-dim"
      >
        <Icono nombre="buscar" />
        <span className="flex-1 text-left">Buscar clientes, proyectos, cobros…</span>
        <kbd className="hidden rounded border border-k-border px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
      </button>
      {abierto && (
        <div className="fixed inset-0 z-50 bg-black/70 p-3 pt-[10vh] backdrop-blur-sm" onMouseDown={() => setAbierto(false)}>
          <div className="mx-auto w-full max-w-xl overflow-hidden rounded-xl border border-k-border bg-k-card shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-k-border px-4">
              <Icono nombre="buscar" className="h-5 w-5 text-k-dim" />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setAbierto(false);
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSel((s) => Math.min(s + 1, res.length - 1));
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSel((s) => Math.max(s - 1, 0));
                  }
                  if (e.key === "Enter" && res[sel]) ir(res[sel]);
                }}
                placeholder="Escribí para buscar…"
                className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-k-dim"
                aria-label="Buscar"
              />
            </div>
            <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
              {res.length === 0 && <li className="px-3 py-6 text-center text-sm text-k-dim">Sin resultados</li>}
              {res.map((r, i) => (
                <li key={`${r.href}-${i}`} role="option" aria-selected={i === sel}>
                  <button
                    type="button"
                    onMouseEnter={() => setSel(i)}
                    onClick={() => ir(r)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${i === sel ? "bg-k-card2" : ""}`}
                  >
                    <span className="w-20 shrink-0 text-[11px] uppercase tracking-wide text-k-dim">{r.tipo}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{r.titulo}</span>
                      {r.detalle && <span className="block truncate text-xs text-k-dim">{r.detalle}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

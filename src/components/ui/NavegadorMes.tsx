"use client";
/**
 * Navegación por mes calendario (RF-COB-10): flechas, selector, "Este mes" y
 * "Todos los meses". Persiste en ?mes=AAAA-MM | ?mes=todos conservando el resto de la URL.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icono } from "../Icono";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function mover(p: string, d: number) {
  const [y, m] = p.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function NavegadorMes({ mes, actual, permitirTodos = true, aclaracion }: { mes: string | "todos"; actual: string; permitirTodos?: boolean; aclaracion?: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const ir = (v: string) => {
    const p = new URLSearchParams(sp.toString());
    p.set("mes", v);
    router.push(`${path}?${p.toString()}`, { scroll: false });
  };
  const todos = mes === "todos";
  const base = todos ? actual : mes;
  const [y, m] = base.split("-").map(Number);
  return (
    <div className="mb-4 space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-k-border bg-k-card">
          <button type="button" className="btn-ghost btn-sm rounded-r-none" onClick={() => ir(mover(base, -1))} aria-label="Mes anterior">
            <Icono nombre="izq" />
          </button>
          <span className="min-w-[150px] px-2 text-center text-sm font-medium capitalize">{todos ? "Todos los meses" : `${MESES[m - 1]} ${y}`}</span>
          <button type="button" className="btn-ghost btn-sm rounded-l-none" onClick={() => ir(mover(base, 1))} aria-label="Mes siguiente">
            <Icono nombre="der" />
          </button>
        </div>
        <input
          type="month"
          className="input w-auto py-1.5"
          value={todos ? "" : mes}
          onChange={(e) => e.target.value && ir(e.target.value)}
          aria-label="Elegir mes"
        />
        <button type="button" className={mes === actual ? "tab-active" : "btn-secondary btn-sm"} onClick={() => ir(actual)}>
          Este mes
        </button>
        {permitirTodos && (
          <button type="button" className={todos ? "tab-active" : "btn-secondary btn-sm"} onClick={() => ir("todos")}>
            Todos los meses
          </button>
        )}
      </div>
      {aclaracion && !todos && <p className="text-xs text-k-dim">{aclaracion}</p>}
    </div>
  );
}

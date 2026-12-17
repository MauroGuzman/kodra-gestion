"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icono } from "../Icono";

function sumar(iso: string, d: number) {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
}
function lunes(iso: string) {
  const t = new Date(`${iso}T00:00:00Z`);
  return sumar(iso, -((t.getUTCDay() + 6) % 7));
}

/** RF-TAR-02: semana anterior/siguiente, selector de fecha y "Esta semana". */
export function NavegadorSemana({ lunesActual, lunesHoy, etiqueta }: { lunesActual: string; lunesHoy: string; etiqueta: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const ir = (v: string) => {
    const p = new URLSearchParams(sp.toString());
    if (v === lunesHoy) p.delete("semana");
    else p.set("semana", v);
    const q = p.toString();
    router.push(`${path}${q ? `?${q}` : ""}`, { scroll: false });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center rounded-lg border border-k-border bg-k-card">
        <button type="button" className="btn-ghost btn-sm rounded-r-none" onClick={() => ir(sumar(lunesActual, -7))} aria-label="Semana anterior">
          <Icono nombre="izq" />
        </button>
        <span className="min-w-[190px] px-2 text-center text-sm font-medium">{etiqueta}</span>
        <button type="button" className="btn-ghost btn-sm rounded-l-none" onClick={() => ir(sumar(lunesActual, 7))} aria-label="Semana siguiente">
          <Icono nombre="der" />
        </button>
      </div>
      <input type="date" className="input w-auto py-1.5" aria-label="Ir a la semana de una fecha" value={lunesActual} onChange={(e) => e.target.value && ir(lunes(e.target.value))} />
      {lunesActual !== lunesHoy && (
        <button type="button" className="btn-secondary btn-sm" onClick={() => ir(lunesHoy)}>
          Esta semana
        </button>
      )}
    </div>
  );
}

/** Línea de hora actual en el calendario (se calcula en el navegador y se actualiza cada minuto). */
export function LineaAhora({ desdeHora, hastaHora, pxPorHora, tz }: { desdeHora: number; hastaHora: number; pxPorHora: number; tz: string }) {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const calc = () => {
      const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
      const [hh, mm] = p.split(":").map(Number);
      setH(hh + mm / 60);
    };
    calc();
    const t = setInterval(calc, 60_000);
    return () => clearInterval(t);
  }, [tz]);
  if (h === null || h < desdeHora || h > hastaHora) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: (h - desdeHora) * pxPorHora }} aria-label="Hora actual">
      <span className="-ml-1 h-2 w-2 rounded-full bg-red-500" />
      <span className="h-px flex-1 bg-red-500" />
    </div>
  );
}

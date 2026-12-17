"use client";
/**
 * Evolución mensual cobrado vs gastos (barras agrupadas, un solo eje) con tooltip.
 * Serie 1 = marca (#10B981), serie 2 = naranja (#e76624): validados para el fondo oscuro.
 */
import { useState } from "react";

type Punto = { etiqueta: string; cobrado: number; gastos: number; neto: number };
const fmt = (v: number) => `$ ${v.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
const corto = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toLocaleString("es-AR", { maximumFractionDigits: 0 })} k` : v.toLocaleString("es-AR"));

export function GraficoEvolucion({ datos }: { datos: Punto[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 760;
  const H = 260;
  const pad = { l: 56, r: 12, t: 12, b: 28 };
  const max = Math.max(1, ...datos.flatMap((d) => [d.cobrado, d.gastos]));
  const paso = Math.pow(10, Math.floor(Math.log10(max)));
  const tope = Math.ceil(max / paso) * paso;
  const ticks = [0, tope / 4, tope / 2, (3 * tope) / 4, tope];
  const ancho = (W - pad.l - pad.r) / Math.max(1, datos.length);
  const barra = Math.max(4, Math.min(22, ancho / 3 - 2));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / tope);
  const barraPath = (x: number, v: number) => {
    const top = y(v);
    const base = y(0);
    const h = base - top;
    if (h <= 0) return "";
    const r = Math.min(4, h, barra / 2);
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + barra - r} Q${x + barra},${top} ${x + barra},${top + r} V${base} Z`;
  };
  const d = hover !== null ? datos[hover] : null;
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-k-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" /> Cobrado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#e76624]" /> Gastos
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Evolución mensual de cobros y gastos">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#262B32" strokeWidth={1} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize={10} fill="#64748B" className="num">
                {corto(t)}
              </text>
            </g>
          ))}
          {datos.map((p, i) => {
            const x0 = pad.l + i * ancho + (ancho - (barra * 2 + 2)) / 2;
            return (
              <g key={p.etiqueta}>
                {hover === i && <rect x={pad.l + i * ancho} y={pad.t} width={ancho} height={H - pad.t - pad.b} fill="#1B1F24" />}
                <path d={barraPath(x0, p.cobrado)} fill="#10B981" />
                <path d={barraPath(x0 + barra + 2, p.gastos)} fill="#e76624" />
                <text x={pad.l + i * ancho + ancho / 2} y={H - 8} textAnchor="middle" fontSize={10} fill="#94A3B8">
                  {p.etiqueta}
                </text>
                <rect x={pad.l + i * ancho} y={pad.t} width={ancho} height={H - pad.t} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)} />
              </g>
            );
          })}
        </svg>
        {d && hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-lg border border-k-border bg-k-bg2 px-3 py-2 text-xs shadow-xl"
            style={{ left: `${Math.min(75, ((pad.l + hover * ancho + ancho) / W) * 100)}%` }}
          >
            <p className="mb-1 font-medium text-k-text">{d.etiqueta}</p>
            <p className="num flex justify-between gap-4 text-k-muted">
              <span>
                <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#10B981]" />
                Cobrado
              </span>
              <span className="text-k-text">{fmt(d.cobrado)}</span>
            </p>
            <p className="num flex justify-between gap-4 text-k-muted">
              <span>
                <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#e76624]" />
                Gastos
              </span>
              <span className="text-k-text">{fmt(d.gastos)}</span>
            </p>
            <p className="num mt-1 flex justify-between gap-4 border-t border-k-border pt-1 text-k-muted">
              <span>Neto</span>
              <span className="text-k-text">{fmt(d.neto)}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

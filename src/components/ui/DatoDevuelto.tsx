"use client";
import { useEstadoForm } from "./Form";
import { CopiarTexto } from "./Copiar";

/** Muestra (dentro de un FormAccion) un valor devuelto por la acción en `datos[clave]`. */
export function DatoDevuelto({ clave, etiqueta, secreto = false, enlace = false }: { clave: string; etiqueta: string; secreto?: boolean; enlace?: boolean }) {
  const e = useEstadoForm();
  const v = e.datos?.[clave];
  if (typeof v !== "string") return null;
  return (
    <div className="space-y-1 rounded-lg border border-k-brand/30 bg-k-brand/5 p-3 text-xs">
      <p className="text-k-muted">{etiqueta}</p>
      <CopiarTexto texto={v} secreto={secreto} />
      {enlace && (
        <a href={v} target="_blank" rel="noopener noreferrer" className="link inline-block pt-1">
          Abrir en una pestaña nueva ↗
        </a>
      )}
    </div>
  );
}

/** Lista de líneas de diagnóstico devueltas en `datos[clave]`. */
export function Diagnostico({ clave }: { clave: string }) {
  const e = useEstadoForm();
  const v = e.datos?.[clave];
  if (!Array.isArray(v)) return null;
  return (
    <ul className="space-y-1 rounded-lg border border-k-border bg-k-bg2 p-3 font-mono text-[11px]">
      {(v as string[]).map((l, i) => (
        <li key={i} className={l.startsWith("✗") ? "text-red-300" : l.startsWith("✓") ? "text-k-mint" : "text-k-muted"}>
          {l}
        </li>
      ))}
    </ul>
  );
}

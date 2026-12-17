"use client";
import { useState } from "react";

export function CopiarTexto({ texto, secreto = false }: { texto: string; secreto?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className={`min-w-0 flex-1 break-all rounded bg-k-bg2 px-2 py-1 font-mono text-[11px] ${secreto ? "text-k-mint" : "text-k-text"}`}>{texto}</code>
      <button
        type="button"
        className="btn-secondary btn-sm shrink-0"
        onClick={() => {
          navigator.clipboard.writeText(texto).then(() => {
            setOk(true);
            setTimeout(() => setOk(false), 1500);
          });
        }}
      >
        {ok ? "¡Copiado!" : "Copiar"}
      </button>
    </div>
  );
}

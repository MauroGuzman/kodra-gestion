"use client";
import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/acciones";
import { BotonEnviar, useEstadoForm } from "@/components/ui/Form";
import { CopiarTexto } from "@/components/ui/Copiar";

export function PassTemporal() {
  const e = useEstadoForm();
  const t = e.datos?.temporal as string | undefined;
  if (!t) return null;
  return (
    <div className="rounded-lg border border-k-brand/30 bg-k-brand/5 p-3 text-xs">
      <p className="mb-1 text-k-muted">Contraseña temporal (se muestra una sola vez):</p>
      <CopiarTexto texto={t} secreto />
    </div>
  );
}

export function ResetPassword({ id, action }: { id: string; action: (p: EstadoAccion, fd: FormData) => Promise<EstadoAccion> }) {
  const [estado, dispatch] = useActionState(action, {});
  return (
    <form action={dispatch}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value="reset" />
      <BotonEnviar className="btn-secondary btn-sm" pendiente="…">
        Restablecer clave
      </BotonEnviar>
      {estado.error && <p className="mt-1 text-xs text-red-300">{estado.error}</p>}
      {typeof estado.datos?.temporal === "string" && (
        <div className="mt-2 w-64 text-left text-xs">
          <CopiarTexto texto={estado.datos.temporal} secreto />
        </div>
      )}
    </form>
  );
}

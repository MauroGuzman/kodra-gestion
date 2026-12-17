"use client";
import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/acciones";
import { useEstadoForm, BotonEnviar } from "@/components/ui/Form";
import { CopiarTexto } from "@/components/ui/Copiar";

/** Muestra el enlace de activación devuelto por la acción (para compartir si el email falla). */
export function EnlaceGenerado() {
  const e = useEstadoForm();
  const enlace = e.datos?.enlace as string | undefined;
  if (!enlace) return null;
  return (
    <div className="rounded-lg border border-k-brand/30 bg-k-brand/5 p-3 text-xs">
      <p className="mb-1 text-k-muted">Enlace de activación (un solo uso, 72 h):</p>
      <CopiarTexto texto={enlace} />
    </div>
  );
}

export function RestablecerAcceso({ userId, action }: { userId: string; action: (p: EstadoAccion, fd: FormData) => Promise<EstadoAccion> }) {
  const [estado, dispatch] = useActionState(action, {});
  return (
    <form action={dispatch} className="w-full sm:w-auto">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="op" value="restablecer" />
      <BotonEnviar className="btn-secondary btn-sm" pendiente="Generando…">
        Restablecer contraseña
      </BotonEnviar>
      {estado.error && <p className="mt-1 text-xs text-red-300">{estado.error}</p>}
      {typeof estado.datos?.enlace === "string" && (
        <div className="mt-2 text-xs">
          <p className="text-k-muted">{estado.mensaje}</p>
          <CopiarTexto texto={estado.datos.enlace} />
        </div>
      )}
    </form>
  );
}

"use client";
import { useActionState } from "react";
import type { EstadoAccion } from "@/lib/acciones";
import { BotonEnviar, Campo, FormAccion } from "./Form";
import { CopiarTexto } from "./Copiar";

type A = (p: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

export function Activar2fa({ iniciar, confirmar }: { iniciar: A; confirmar: A }) {
  const [estado, dispatch] = useActionState(iniciar, {});
  const qr = estado.datos?.qr as string | undefined;
  const secreto = estado.datos?.secreto as string | undefined;
  if (!qr || !secreto) {
    return (
      <form action={dispatch} className="space-y-3">
        <p className="text-sm text-k-muted">Protegé tu cuenta con un código de tu app de autenticación (Google Authenticator, Authy, 1Password, Bitwarden…).</p>
        {estado.error && <p className="text-sm text-red-300">{estado.error}</p>}
        <BotonEnviar className="btn-primary" pendiente="Generando…">
          Activar 2FA
        </BotonEnviar>
      </form>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-k-muted">1. Escaneá el código QR con tu app. Si no podés, cargá la clave manualmente.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="Código QR para 2FA" width={180} height={180} className="rounded-lg" />
      <CopiarTexto texto={secreto} secreto />
      <FormAccion action={confirmar} className="space-y-3">
        <Campo nombre="codigo" etiqueta="2. Ingresá el código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" requerido />
        <BotonEnviar>Confirmar y activar</BotonEnviar>
      </FormAccion>
    </div>
  );
}

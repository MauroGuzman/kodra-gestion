import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/auth/sesion";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { segundoFactor } from "@/app/(auth)/acciones";

export const metadata: Metadata = { title: "Verificación en dos pasos" };

export default async function Portal2faPage() {
  const s = await leerSesion("PORTAL");
  if (!s) redirect("/portal/login");
  if (!s.pendiente2fa) redirect("/portal");
  return (
    <FormAccion action={segundoFactor}>
      <input type="hidden" name="superficie" value="PORTAL" />
      <p className="text-sm text-k-muted">Ingresá el código de 6 dígitos de tu app de autenticación.</p>
      <Campo nombre="codigo" etiqueta="Código" inputMode="numeric" autoComplete="one-time-code" requerido autoFocus />
      <BotonEnviar className="btn-primary w-full" pendiente="Verificando…">
        Verificar
      </BotonEnviar>
    </FormAccion>
  );
}

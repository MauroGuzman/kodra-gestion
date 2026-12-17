import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/auth/sesion";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { segundoFactor } from "../../acciones";

export const metadata: Metadata = { title: "Verificación en dos pasos" };

export default async function Login2faPage() {
  const s = await leerSesion("PANEL");
  if (!s) redirect("/login");
  if (!s.pendiente2fa) redirect("/");
  return (
    <FormAccion action={segundoFactor}>
      <input type="hidden" name="superficie" value="PANEL" />
      <p className="text-sm text-k-muted">Ingresá el código de 6 dígitos de tu app de autenticación.</p>
      <Campo nombre="codigo" etiqueta="Código" inputMode="numeric" autoComplete="one-time-code" requerido autoFocus />
      <BotonEnviar className="btn-primary w-full" pendiente="Verificando…">
        Verificar
      </BotonEnviar>
    </FormAccion>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/auth/sesion";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { loginPanel } from "../acciones";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  const s = await leerSesion("PANEL");
  if (s && !s.pendiente2fa) redirect("/");
  return (
    <FormAccion action={loginPanel}>
      <Campo nombre="email" etiqueta="Email" tipo="email" autoComplete="username" requerido autoFocus />
      <Campo nombre="password" etiqueta="Contraseña" tipo="password" autoComplete="current-password" requerido />
      <BotonEnviar className="btn-primary w-full" pendiente="Verificando…">
        Ingresar
      </BotonEnviar>
      <p className="text-center text-xs text-k-dim">¿Sos cliente? Ingresá desde el <a className="link" href="/portal/login">portal de clientes</a>.</p>
    </FormAccion>
  );
}

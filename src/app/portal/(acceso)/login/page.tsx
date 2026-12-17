import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/auth/sesion";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { loginPortal } from "../../acciones";

export const metadata: Metadata = { title: "Portal de clientes" };

export default async function LoginPortalPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await leerSesion("PORTAL");
  if (s && !s.pendiente2fa) redirect("/portal");
  const { error } = await searchParams;
  return (
    <FormAccion action={loginPortal}>
      {error === "sso" && <p className="rounded-lg border border-k-danger/40 bg-k-danger/10 px-3 py-2 text-sm text-red-200">No pudimos validar el acceso desde tu sistema. Volvé a intentarlo desde allí o ingresá con tu email.</p>}
      <Campo nombre="email" etiqueta="Email" tipo="email" autoComplete="username" requerido autoFocus />
      <Campo nombre="password" etiqueta="Contraseña" tipo="password" autoComplete="current-password" requerido />
      <BotonEnviar className="btn-primary w-full" pendiente="Verificando…">
        Ingresar
      </BotonEnviar>
      <p className="text-center text-xs text-k-dim">¿Olvidaste tu contraseña o no tenés acceso? Pedile a tu contacto en Kodra un enlace de activación.</p>
    </FormAccion>
  );
}

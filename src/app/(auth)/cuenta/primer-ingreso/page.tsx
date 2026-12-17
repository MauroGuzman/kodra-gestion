import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { leerSesion } from "@/lib/auth/sesion";
import { BotonEnviar, Campo, FormAccion } from "@/components/ui/Form";
import { primerIngreso } from "../../acciones";

export const metadata: Metadata = { title: "Definí tu contraseña" };

export default async function PrimerIngresoPage() {
  const s = await leerSesion("PANEL");
  if (!s) redirect("/login");
  if (s.pendiente2fa) redirect("/login/2fa");
  if (s.usuario.passwordCambiadaAt) redirect("/");
  return (
    <FormAccion action={primerIngreso}>
      <p className="text-sm text-k-muted">
        Hola {s.usuario.nombre}. Por seguridad, reemplazá la contraseña temporal antes de continuar. Mínimo 10 caracteres, con letras y números.
      </p>
      <Campo nombre="nueva" etiqueta="Nueva contraseña" tipo="password" autoComplete="new-password" requerido />
      <Campo nombre="repetir" etiqueta="Repetir contraseña" tipo="password" autoComplete="new-password" requerido />
      <BotonEnviar className="btn-primary w-full">Guardar y continuar</BotonEnviar>
    </FormAccion>
  );
}

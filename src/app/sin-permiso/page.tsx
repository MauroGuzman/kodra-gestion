import Link from "next/link";
import { KodraMark } from "@/components/Logo";

export default function SinPermiso() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <KodraMark size={56} />
      <h1 className="h1">No tenés permiso para ver esta sección</h1>
      <p className="max-w-sm text-sm text-k-muted">Esta pantalla está reservada a los socios administradores de Kodra. Si creés que es un error, pedile acceso a un socio.</p>
      <Link href="/" className="btn-secondary">
        Volver al inicio
      </Link>
    </main>
  );
}

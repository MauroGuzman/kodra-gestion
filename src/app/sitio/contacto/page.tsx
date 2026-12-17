import type { Metadata } from "next";
import { Titulo } from "@/components/sitio/Bloques";
import { FormContacto } from "@/components/sitio/FormContacto";
import { getConfig } from "@/lib/config";
import { selloFormulario } from "@/modules/web/antispam";

export const metadata: Metadata = { title: "Contacto" };
export const dynamic = "force-dynamic";

export default async function Contacto() {
  const web = await getConfig("web");
  const wa = web.whatsapp.replace(/\D/g, "");
  return (
    <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1fr_1.3fr]">
      <div>
        <Titulo eyebrow="Contacto" titulo="Hablemos de tu proyecto" texto="Completá el formulario o escribinos por el canal que prefieras." />
        <ul className="space-y-3 text-sm">
          {web.email && (
            <li>
              <span className="block text-xs text-k-dim">Email</span>
              <a href={`mailto:${web.email}`} className="text-k-mint hover:underline">
                {web.email}
              </a>
            </li>
          )}
          {wa && (
            <li>
              <span className="block text-xs text-k-dim">WhatsApp</span>
              <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="text-k-mint hover:underline">
                {web.whatsapp}
              </a>
            </li>
          )}
          {web.telefono && (
            <li>
              <span className="block text-xs text-k-dim">Teléfono</span>
              {web.telefono}
            </li>
          )}
          {web.ubicacion && (
            <li>
              <span className="block text-xs text-k-dim">Ubicación</span>
              {web.ubicacion}
            </li>
          )}
        </ul>
      </div>
      <div className="relative rounded-2xl border border-k-border bg-k-card p-6 sm:p-8">
        <FormContacto sello={selloFormulario()} />
      </div>
    </section>
  );
}

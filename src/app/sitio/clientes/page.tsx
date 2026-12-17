import type { Metadata } from "next";
import { GrillaClientes, Llamado, Titulo } from "@/components/sitio/Bloques";
import { basePublica, datosSitio } from "@/modules/web/publico";

export const metadata: Metadata = { title: "Clientes" };
export const dynamic = "force-dynamic";

export default async function Clientes() {
  const [d, base] = await Promise.all([datosSitio(), basePublica()]);
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <Titulo eyebrow="Clientes" titulo="Empresas que confían en nosotros" />
        <GrillaClientes clientes={d.clientes} conDescripcion />
      </section>
      <Llamado base={base} />
    </>
  );
}

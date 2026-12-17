import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requiereSocio } from "@/lib/auth/sesion";
import { prisma } from "@/lib/db";
import { Encabezado, TablaWrap, Tabs, Vacio } from "@/components/ui/Basicos";
import { AbrirDialogo, BotonEnviar, FormAccion } from "@/components/ui/Form";
import { ESTADO_CLIENTE } from "@/lib/etiquetas";
import { saldoPorMoneda } from "@/modules/clientes/servicio";
import { formatMonto } from "@/lib/dinero";
import { CamposCliente } from "./CamposCliente";
import { guardarCliente } from "./acciones";
import { LogoMini } from "@/components/panel/LogoMini";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string }> }) {
  await requiereSocio();
  const sp = await searchParams;
  const estado = sp.estado && sp.estado in ESTADO_CLIENTE ? (sp.estado as keyof typeof ESTADO_CLIENTE) : undefined;
  const q = sp.q?.trim();
  const where: Prisma.ClienteWhereInput = {
    ...(estado ? { estado } : {}),
    ...(q ? { OR: [{ nombre: { contains: q, mode: "insensitive" } }, { razonSocial: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [clientes, conteo] = await Promise.all([
    prisma.cliente.findMany({ where, orderBy: { nombre: "asc" }, include: { _count: { select: { proyectos: true } } } }),
    prisma.cliente.groupBy({ by: ["estado"], _count: true }),
  ]);
  const saldos = await Promise.all(clientes.map((c) => saldoPorMoneda({ proyecto: { clienteId: c.id } })));
  const n = (e: string) => conteo.find((x) => x.estado === e)?._count ?? 0;
  const href = (e?: string) => `/clientes?${new URLSearchParams({ ...(e ? { estado: e } : {}), ...(q ? { q } : {}) })}`;

  return (
    <>
      <Encabezado
        titulo="Clientes"
        subtitulo="Empresas y personas que contratan a Kodra."
        acciones={
          <AbrirDialogo boton="+ Nuevo cliente" titulo="Nuevo cliente" ancho="max-w-2xl">
            <FormAccion action={guardarCliente} irA={(e) => (e.datos?.id ? `/clientes/${e.datos.id}` : undefined)}>
              <CamposCliente />
              <div className="flex justify-end">
                <BotonEnviar>Crear cliente</BotonEnviar>
              </div>
            </FormAccion>
          </AbrirDialogo>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Tabs
          activo={estado ?? "todos"}
          items={[
            { valor: "todos", texto: "Todos", href: href(), cantidad: n("POTENCIAL") + n("ACTIVO") + n("INACTIVO") },
            { valor: "ACTIVO", texto: "Activos", href: href("ACTIVO"), cantidad: n("ACTIVO") },
            { valor: "POTENCIAL", texto: "Potenciales", href: href("POTENCIAL"), cantidad: n("POTENCIAL") },
            { valor: "INACTIVO", texto: "Inactivos", href: href("INACTIVO"), cantidad: n("INACTIVO") },
          ]}
        />
        <form className="sm:ml-auto">
          {estado && <input type="hidden" name="estado" value={estado} />}
          <input name="q" defaultValue={q} placeholder="Buscar cliente…" className="input sm:w-64" />
        </form>
      </div>
      {clientes.length === 0 ? (
        <Vacio titulo="No hay clientes para mostrar" texto="Creá el primer cliente para empezar a cargar proyectos y cobros." />
      ) : (
        <div className="card">
          <TablaWrap>
            <table className="tabla">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th className="hidden md:table-cell">Contacto</th>
                  <th className="text-right">Proyectos</th>
                  <th className="text-right">Saldo pendiente</th>
                </tr>
              </thead>
              <tbody>
                {clientes.map((c, i) => {
                  const s = saldos[i];
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/clientes/${c.id}`} className="flex items-center gap-3 hover:text-k-mint">
                          <LogoMini assetId={c.logoId} nombre={c.nombre} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{c.nombre}</span>
                            {c.razonSocial && <span className="block truncate text-xs text-k-dim">{c.razonSocial}</span>}
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className={c.estado === "ACTIVO" ? "badge-ok" : c.estado === "POTENCIAL" ? "badge-info" : "badge-mute"}>{ESTADO_CLIENTE[c.estado]}</span>
                      </td>
                      <td className="hidden text-k-muted md:table-cell">{c.email ?? c.telefono ?? "—"}</td>
                      <td className="num text-right">{c._count.proyectos}</td>
                      <td className="num text-right">
                        {s.saldo.ARS.isZero() && s.saldo.USD.isZero() ? (
                          <span className="text-k-dim">—</span>
                        ) : (
                          <span className={!s.vencido.ARS.isZero() || !s.vencido.USD.isZero() ? "text-red-300" : ""}>
                            {!s.saldo.ARS.isZero() && <span className="block">{formatMonto(s.saldo.ARS, "ARS")}</span>}
                            {!s.saldo.USD.isZero() && <span className="block">{formatMonto(s.saldo.USD, "USD")}</span>}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TablaWrap>
        </div>
      )}
    </>
  );
}

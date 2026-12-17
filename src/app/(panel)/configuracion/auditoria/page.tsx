import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Seccion, TablaWrap } from "@/components/ui/Basicos";
import { formatFechaHora } from "@/lib/fechas";

export const metadata: Metadata = { title: "Auditoría" };

const POR_PAGINA = 100;

export default async function AuditoriaPage({ searchParams }: { searchParams: Promise<{ q?: string; actor?: string; p?: string }> }) {
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.p ?? 1) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.q ? { OR: [{ accion: { contains: sp.q, mode: "insensitive" } }, { entidad: { contains: sp.q, mode: "insensitive" } }, { actorNombre: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(sp.actor ? { actorId: sp.actor } : {}),
  };
  const [items, total, usuarios] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA }),
    prisma.auditLog.count({ where }),
    prisma.user.findMany({ where: { rol: { in: ["SOCIO", "COLABORADOR"] } }, select: { id: true, nombre: true } }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const qs = (p: number) => `?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(sp.actor ? { actor: sp.actor } : {}), p: String(p) })}`;
  return (
    <Seccion titulo={`Registro de auditoría (${total.toLocaleString("es-AR")})`}>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Acción, entidad o autor…" className="input max-w-xs" />
        <select name="actor" defaultValue={sp.actor ?? ""} className="input max-w-xs">
          <option value="">Todos los usuarios</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
        <button className="btn-secondary">Filtrar</button>
      </form>
      <TablaWrap>
        <table className="tabla">
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th>Quién</th>
              <th>Acción</th>
              <th className="hidden lg:table-cell">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <td className="num whitespace-nowrap text-k-muted">{formatFechaHora(a.createdAt)}</td>
                <td>
                  <span className="block">{a.actorNombre ?? "—"}</span>
                  <span className="text-xs text-k-dim">
                    {a.actorTipo === "API_FINANZAS" ? "API de finanzas" : a.actorTipo === "SISTEMA" ? "Proceso automático" : a.actorTipo === "SSO" ? "SSO" : a.actorTipo === "PUBLICO" ? "Sitio público" : "Usuario"}
                    {a.ip ? ` · ${a.ip}` : ""}
                  </span>
                </td>
                <td>
                  <code className="text-xs text-k-mint">{a.accion}</code>
                  <span className="block text-xs text-k-dim">
                    {a.entidad}
                    {a.entidadId ? ` · ${a.entidadId.slice(-8)}` : ""}
                  </span>
                </td>
                <td className="hidden max-w-md lg:table-cell">
                  {a.datos ? <code className="line-clamp-3 break-all text-[11px] text-k-dim">{JSON.stringify(a.datos)}</code> : <span className="text-k-dim">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaWrap>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-k-dim">
          Página {pagina} de {paginas}
        </span>
        <div className="flex gap-2">
          {pagina > 1 && (
            <a href={qs(pagina - 1)} className="btn-secondary btn-sm">
              Anterior
            </a>
          )}
          {pagina < paginas && (
            <a href={qs(pagina + 1)} className="btn-secondary btn-sm">
              Siguiente
            </a>
          )}
        </div>
      </div>
    </Seccion>
  );
}

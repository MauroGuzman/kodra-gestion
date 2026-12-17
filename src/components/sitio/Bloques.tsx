import Link from "next/link";
import type { datosSitio } from "@/modules/web/publico";
import { Revelar } from "./Revelar";
import { IconoServicio } from "./IconoServicio";

type D = Awaited<ReturnType<typeof datosSitio>>;

export function Titulo({ eyebrow, titulo, texto }: { eyebrow?: string; titulo: string; texto?: string }) {
  return (
    <Revelar className="mb-10 max-w-2xl">
      {eyebrow && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-k-mint">{eyebrow}</p>}
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{titulo}</h2>
      {texto && <p className="mt-3 text-k-muted">{texto}</p>}
    </Revelar>
  );
}

function Iniciales({ nombre, size = 48 }: { nombre: string; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-xl border border-k-border bg-k-card2 font-semibold text-k-muted" style={{ width: size, height: size }}>
      {nombre
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("")}
    </span>
  );
}

function Img({ id, nombre, size = 48, redondo = false }: { id: string | null; nombre: string; size?: number; redondo?: boolean }) {
  if (!id) return <Iniciales nombre={nombre} size={size} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/assets/publico/${id}`} alt={nombre} width={size} height={size} loading="lazy" decoding="async" className={`shrink-0 bg-white/5 object-contain ${redondo ? "rounded-full object-cover" : "rounded-xl"}`} style={{ width: size, height: size }} />;
}

export function GrillaServicios({ servicios }: { servicios: D["servicios"] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {servicios.map((s, i) => (
        <Revelar key={s.id} retraso={i * 60}>
          <article className="group h-full rounded-2xl border border-k-border bg-k-card p-6 transition hover:border-k-brand/40 motion-safe:hover:-translate-y-0.5">
            <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-k-brand/10 text-k-mint ring-1 ring-k-brand/20">
              <IconoServicio nombre={s.icono} />
            </span>
            <h3 className="text-lg font-semibold">{s.titulo}</h3>
            <p className="mt-2 text-sm leading-relaxed text-k-muted">{s.descripcion}</p>
          </article>
        </Revelar>
      ))}
    </div>
  );
}

export function GrillaPortfolio({ proyectos }: { proyectos: D["proyectos"] }) {
  if (!proyectos.length) return <p className="text-k-muted">Muy pronto vas a ver aquí nuestros trabajos.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {proyectos.map((p, i) => (
        <Revelar key={p.id} retraso={(i % 3) * 70}>
          <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-k-border bg-k-card">
            <div className="h-1.5" style={{ background: `linear-gradient(90deg, ${p.color}, transparent)` }} />
            <div className="flex flex-1 flex-col p-6">
              <div className="flex items-center gap-3">
                <Img id={p.logoId} nombre={p.nombre} size={44} />
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{p.nombre}</h3>
                  <p className="text-xs text-k-muted">
                    {p.tipo}
                    {p.cliente ? ` · ${p.cliente}` : ""}
                  </p>
                </div>
              </div>
              {p.descripcion && <p className="mt-4 flex-1 text-sm leading-relaxed text-k-muted">{p.descripcion}</p>}
              {p.stack.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {p.stack.slice(0, 6).map((t) => (
                    <li key={t} className="rounded-full border border-k-border px-2 py-0.5 text-[11px] text-k-muted">
                      {t}
                    </li>
                  ))}
                </ul>
              )}
              {p.url && (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="mt-4 text-sm text-k-mint hover:underline">
                  Visitar sitio ↗
                </a>
              )}
            </div>
          </article>
        </Revelar>
      ))}
    </div>
  );
}

export function GrillaClientes({ clientes, conDescripcion = false }: { clientes: D["clientes"]; conDescripcion?: boolean }) {
  if (!clientes.length) return <p className="text-k-muted">Pronto compartiremos las empresas que confían en nosotros.</p>;
  return (
    <div className={`grid gap-4 ${conDescripcion ? "sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"}`}>
      {clientes.map((c, i) => (
        <Revelar key={c.id} retraso={(i % 5) * 50}>
          <div className={`flex h-full items-center gap-3 rounded-2xl border border-k-border bg-k-card p-4 ${conDescripcion ? "items-start" : "flex-col justify-center text-center"}`}>
            <Img id={c.logoId} nombre={c.nombre} size={conDescripcion ? 48 : 56} />
            <div className="min-w-0">
              <p className="text-sm font-medium">{c.nombre}</p>
              {conDescripcion && c.descripcionPublica && <p className="mt-1 text-sm text-k-muted">{c.descripcionPublica}</p>}
            </div>
          </div>
        </Revelar>
      ))}
    </div>
  );
}

export function GrillaEquipo({ equipo }: { equipo: D["equipo"] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {equipo.map((m, i) => (
        <Revelar key={m.id} retraso={i * 70}>
          <article className="h-full rounded-2xl border border-k-border bg-k-card p-6 text-center">
            <div className="mx-auto mb-4 w-fit">
              <Img id={m.fotoId} nombre={m.nombre} size={96} redondo />
            </div>
            <h3 className="font-semibold">{m.nombre}</h3>
            <p className="text-sm text-k-mint">{m.rol}</p>
            {m.bio && <p className="mt-3 text-sm leading-relaxed text-k-muted">{m.bio}</p>}
          </article>
        </Revelar>
      ))}
    </div>
  );
}

export function Llamado({ base }: { base: string }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16">
      <Revelar>
        <div className="relative overflow-hidden rounded-3xl border border-k-brand/30 bg-gradient-to-br from-k-brand/15 via-k-card to-k-card p-8 sm:p-12">
          <h2 className="max-w-xl text-2xl font-semibold tracking-tight sm:text-3xl">¿Tenés un proyecto en mente?</h2>
          <p className="mt-2 max-w-xl text-k-muted">Contanos qué necesitás y te respondemos con una propuesta a medida.</p>
          <Link href={`${base}/contacto`} className="btn-primary mt-6">
            Escribinos
          </Link>
        </div>
      </Revelar>
    </section>
  );
}

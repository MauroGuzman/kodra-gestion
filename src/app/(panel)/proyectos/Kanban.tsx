"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Barra, Semaforo } from "@/components/ui/Basicos";
import { LogoMini } from "@/components/panel/LogoMini";
import { reordenar } from "./acciones";

export type Tarjeta = {
  id: string;
  nombre: string;
  color: string;
  logoId: string | null;
  cliente: string;
  tipo: string;
  salud: { color: "verde" | "amarillo" | "rojo"; motivos: string[] };
  checklist: { hechos: number; total: number };
  referente: string | null;
  plan: string | null;
  entrega: string | null;
  entregaVencida: boolean;
  proximoCobro: { texto: string; vencido: boolean } | null;
};

export type Columna = { estado: string; titulo: string };

function TarjetaVista({ t, arrastrando = false }: { t: Tarjeta; arrastrando?: boolean }) {
  const pct = t.checklist.total ? Math.round((t.checklist.hechos / t.checklist.total) * 100) : null;
  return (
    <div className={`rounded-xl border bg-k-card p-3 text-left transition ${arrastrando ? "border-k-brand shadow-2xl shadow-black/60" : "border-k-border hover:border-k-dim"}`} style={{ borderLeft: `3px solid ${t.color}` }}>
      <div className="flex items-start gap-2.5">
        <LogoMini assetId={t.logoId} nombre={t.nombre} size={32} />
        <div className="min-w-0 flex-1">
          <Link href={`/proyectos/${t.id}`} className="block truncate text-sm font-semibold hover:text-k-mint" onPointerDown={(e) => e.stopPropagation()}>
            {t.nombre}
          </Link>
          <p className="truncate text-xs text-k-muted">
            {t.cliente} · {t.tipo}
          </p>
        </div>
        <Semaforo color={t.salud.color} titulo={t.salud.motivos.join(" · ") || "Salud óptima"} />
      </div>
      {t.salud.motivos.length > 0 && <p className={`mt-2 text-[11px] ${t.salud.color === "rojo" ? "text-red-300" : "text-amber-300"}`}>{t.salud.motivos.join(" · ")}</p>}
      {pct !== null && (
        <div className="mt-2.5">
          <div className="mb-1 flex justify-between text-[11px] text-k-dim">
            <span>Checklist</span>
            <span className="num">
              {t.checklist.hechos}/{t.checklist.total} · {pct} %
            </span>
          </div>
          <Barra valor={pct} />
        </div>
      )}
      <dl className="mt-2.5 space-y-0.5 text-[11px]">
        {t.referente && (
          <div className="flex justify-between gap-2">
            <dt className="text-k-dim">Responsable</dt>
            <dd className="truncate">{t.referente}</dd>
          </div>
        )}
        {t.plan && (
          <div className="flex justify-between gap-2">
            <dt className="text-k-dim">Plan</dt>
            <dd className="num truncate">{t.plan}</dd>
          </div>
        )}
        {t.entrega && (
          <div className="flex justify-between gap-2">
            <dt className="text-k-dim">Entrega</dt>
            <dd className={`num ${t.entregaVencida ? "text-red-300" : ""}`}>{t.entrega}</dd>
          </div>
        )}
        {t.proximoCobro && (
          <div className="flex justify-between gap-2">
            <dt className="text-k-dim">Próximo cobro</dt>
            <dd className={`num truncate ${t.proximoCobro.vencido ? "text-red-300" : ""}`}>{t.proximoCobro.texto}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function TarjetaOrdenable({ t, habilitado }: { t: Tarjeta; habilitado: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id, disabled: !habilitado });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }}
      {...attributes}
      {...listeners}
      className={habilitado ? "cursor-grab touch-manipulation active:cursor-grabbing" : ""}
      aria-roledescription="tarjeta arrastrable"
    >
      <TarjetaVista t={t} />
    </li>
  );
}

function ColumnaVista({ col, ids, tarjetas, habilitado }: { col: Columna; ids: string[]; tarjetas: Map<string, Tarjeta>; habilitado: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${col.estado}` });
  return (
    <section className={`flex min-w-0 flex-col rounded-xl border bg-k-bg2 ${isOver ? "border-k-brand/60" : "border-k-border"}`} aria-label={col.titulo}>
      <header className="flex items-center justify-between px-3 py-2.5">
        <h2 className="text-sm font-semibold">{col.titulo}</h2>
        <span className="num rounded-full bg-k-card2 px-2 py-0.5 text-xs text-k-muted">{ids.length}</span>
      </header>
      <SortableContext id={col.estado} items={ids} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-[72px] flex-1 flex-col gap-2 px-2 pb-2">
          {ids.map((id) => {
            const t = tarjetas.get(id);
            return t ? <TarjetaOrdenable key={id} t={t} habilitado={habilitado} /> : null;
          })}
          {ids.length === 0 && <li className="rounded-lg border border-dashed border-k-border px-3 py-5 text-center text-xs text-k-dim">{habilitado ? "Soltá un proyecto aquí" : "Sin proyectos"}</li>}
        </ul>
      </SortableContext>
    </section>
  );
}

export function KanbanProyectos({ columnas, inicial, tarjetas: lista, editable }: { columnas: Columna[]; inicial: Record<string, string[]>; tarjetas: Tarjeta[]; editable: boolean }) {
  const tarjetas = useMemo(() => new Map(lista.map((t) => [t.id, t])), [lista]);
  const [cols, setCols] = useState(inicial);
  const [base, setBase] = useState(inicial);
  const [activo, setActivo] = useState<string | null>(null);
  const [origen, setOrigen] = useState<Record<string, string[]> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const router = useRouter();

  // Si el servidor trae datos nuevos (router.refresh), sincronizar.
  if (inicial !== base) {
    setBase(inicial);
    setCols(inicial);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const columnaDe = (id: string, estado = cols): string | undefined => (id.startsWith("col:") ? id.slice(4) : Object.keys(estado).find((k) => estado[k].includes(id)));

  function onStart(e: DragStartEvent) {
    setActivo(String(e.active.id));
    setOrigen(cols);
    setError(null);
  }

  function onOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const a = String(active.id);
    const o = String(over.id);
    const desde = columnaDe(a);
    const hacia = columnaDe(o);
    if (!desde || !hacia || desde === hacia) return;
    setCols((prev) => {
      const origenIds = prev[desde].filter((x) => x !== a);
      const destino = [...prev[hacia]];
      const idx = o.startsWith("col:") ? destino.length : Math.max(0, destino.indexOf(o));
      destino.splice(idx, 0, a);
      return { ...prev, [desde]: origenIds, [hacia]: destino };
    });
  }

  function onEnd(e: DragEndEvent) {
    const a = String(e.active.id);
    const over = e.over ? String(e.over.id) : null;
    setActivo(null);
    if (!over || !origen) {
      if (origen) setCols(origen);
      return;
    }
    const col = columnaDe(a);
    if (!col) return;
    let ids = cols[col];
    if (!over.startsWith("col:") && columnaDe(over) === col) {
      const from = ids.indexOf(a);
      const to = ids.indexOf(over);
      if (from !== to && to >= 0) ids = arrayMove(ids, from, to);
    }
    const prevCol = columnaDe(a, origen);
    const sinCambios = prevCol === col && JSON.stringify(origen[col]) === JSON.stringify(ids);
    const nuevo = { ...cols, [col]: ids };
    setCols(nuevo);
    if (sinCambios) return;
    const respaldo = origen;
    startTransition(async () => {
      const r = await reordenar(col, ids, a);
      if (!r.ok) {
        setCols(respaldo);
        setError(r.error ?? "No se pudo mover el proyecto.");
      } else router.refresh();
    });
  }

  return (
    <>
      {error && (
        <div role="alert" className="mb-3 rounded-lg border border-k-danger/40 bg-k-danger/10 px-3 py-2 text-sm text-red-200">
          {error}
        </div>
      )}
      {pendiente && <p className="mb-2 text-xs text-k-dim">Guardando cambios…</p>}
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => origen && setCols(origen)}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {columnas.map((c) => (
            <ColumnaVista key={c.estado} col={c} ids={cols[c.estado] ?? []} tarjetas={tarjetas} habilitado={editable} />
          ))}
        </div>
        <DragOverlay>{activo && tarjetas.get(activo) ? <TarjetaVista t={tarjetas.get(activo)!} arrastrando /> : null}</DragOverlay>
      </DndContext>
      {editable && <p className="mt-3 text-xs text-k-dim">Arrastrá las tarjetas para cambiar el estado u ordenar (en el celular, mantené presionado). Cada cambio queda registrado en la bitácora.</p>}
    </>
  );
}

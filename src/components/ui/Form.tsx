"use client";
/**
 * Formularios con Server Actions: muestra errores por campo y generales (RF-GEN-04),
 * mensajes de éxito, y opcionalmente reinicia el formulario o navega al terminar.
 */
import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { EstadoAccion } from "@/lib/acciones";

type Accion = (prev: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;

const CtxForm = createContext<EstadoAccion>({});
/** Si el formulario está dentro de un diálogo, se cierra solo al guardar con éxito. */
const CtxDialogo = createContext<(() => void) | null>(null);

export function FormAccion({
  action,
  children,
  className = "space-y-4",
  resetAlExito = false,
  irA,
  alExito,
  mostrarExito = true,
  id,
}: {
  action: Accion;
  children: ReactNode;
  className?: string;
  resetAlExito?: boolean;
  irA?: string | ((e: EstadoAccion) => string | undefined);
  alExito?: (e: EstadoAccion) => void;
  mostrarExito?: boolean;
  id?: string;
}) {
  const [estado, dispatch] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const cerrarDialogo = useContext(CtxDialogo);
  useEffect(() => {
    if (!estado.ts || !estado.ok) return;
    if (resetAlExito) ref.current?.reset();
    if (cerrarDialogo && !estado.datos?.mantenerAbierto) cerrarDialogo();
    alExito?.(estado);
    const destino = typeof irA === "function" ? irA(estado) : irA;
    if (destino) router.push(destino);
    else router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.ts]);
  return (
    <CtxForm.Provider value={estado}>
      <form ref={ref} action={dispatch} className={className} id={id} noValidate>
        {estado.error && (
          <div role="alert" className="rounded-lg border border-k-danger/40 bg-k-danger/10 px-3 py-2 text-sm text-red-200">
            {estado.error}
          </div>
        )}
        {mostrarExito && estado.ok && estado.mensaje && (
          <div role="status" className="rounded-lg border border-k-brand/30 bg-k-brand/10 px-3 py-2 text-sm text-k-mint">
            {estado.mensaje}
          </div>
        )}
        {children}
      </form>
    </CtxForm.Provider>
  );
}

export function useEstadoForm() {
  return useContext(CtxForm);
}

export function ErrorCampo({ nombre }: { nombre: string }) {
  const e = useEstadoForm();
  const msg = e.campos?.[nombre];
  return msg ? <p className="mt-1 text-xs text-red-300">{msg}</p> : null;
}

type CampoProps = {
  nombre: string;
  etiqueta: string;
  tipo?: string;
  defecto?: string | number | null;
  placeholder?: string;
  ayuda?: ReactNode;
  requerido?: boolean;
  className?: string;
  autoComplete?: string;
  inputMode?: "text" | "decimal" | "numeric" | "email" | "tel" | "url";
  min?: string | number;
  max?: string | number;
  step?: string | number;
  autoFocus?: boolean;
};

export function Campo({ nombre, etiqueta, tipo = "text", defecto, placeholder, ayuda, requerido, className, autoComplete, inputMode, min, max, step, autoFocus }: CampoProps) {
  const e = useEstadoForm();
  const err = e.campos?.[nombre];
  return (
    <div className={className}>
      <label htmlFor={`f-${nombre}`} className="label">
        {etiqueta}
        {requerido && <span className="text-k-mint"> *</span>}
      </label>
      <input
        id={`f-${nombre}`}
        name={nombre}
        type={tipo}
        defaultValue={defecto ?? undefined}
        placeholder={placeholder}
        className={`input ${err ? "border-k-danger/60" : ""}`}
        aria-invalid={!!err}
        autoComplete={autoComplete}
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        autoFocus={autoFocus}
      />
      {ayuda && !err && <p className="mt-1 text-xs text-k-dim">{ayuda}</p>}
      <ErrorCampo nombre={nombre} />
    </div>
  );
}

/** Importe con formato local (acepta 150.000 / 1.234,56 / 1234.56) — RF-COB-12 */
export function CampoImporte(props: Omit<CampoProps, "tipo" | "inputMode">) {
  return <Campo {...props} tipo="text" inputMode="decimal" placeholder={props.placeholder ?? "Ej: 150.000 o 1.234,56"} />;
}

export function CampoArea({ nombre, etiqueta, defecto, placeholder, filas = 3, requerido, className, ayuda }: { nombre: string; etiqueta: string; defecto?: string | null; placeholder?: string; filas?: number; requerido?: boolean; className?: string; ayuda?: ReactNode }) {
  const e = useEstadoForm();
  return (
    <div className={className}>
      <label htmlFor={`f-${nombre}`} className="label">
        {etiqueta}
        {requerido && <span className="text-k-mint"> *</span>}
      </label>
      <textarea id={`f-${nombre}`} name={nombre} defaultValue={defecto ?? undefined} placeholder={placeholder} rows={filas} className="input" />
      {ayuda && <p className="mt-1 text-xs text-k-dim">{ayuda}</p>}
      <ErrorCampo nombre={nombre} />
    </div>
  );
}

export function CampoSelect({
  nombre,
  etiqueta,
  opciones,
  defecto,
  requerido,
  className,
  vacio,
  ayuda,
}: {
  nombre: string;
  etiqueta: string;
  opciones: Array<{ valor: string; texto: string }>;
  defecto?: string | null;
  requerido?: boolean;
  className?: string;
  vacio?: string;
  ayuda?: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={`f-${nombre}`} className="label">
        {etiqueta}
        {requerido && <span className="text-k-mint"> *</span>}
      </label>
      <select id={`f-${nombre}`} name={nombre} defaultValue={defecto ?? ""} className="input">
        {vacio !== undefined && <option value="">{vacio}</option>}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
      {ayuda && <p className="mt-1 text-xs text-k-dim">{ayuda}</p>}
      <ErrorCampo nombre={nombre} />
    </div>
  );
}

export function CampoCheck({ nombre, etiqueta, defecto, ayuda }: { nombre: string; etiqueta: string; defecto?: boolean; ayuda?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input type="checkbox" name={nombre} defaultChecked={defecto} className="mt-0.5 h-4 w-4 accent-[#10B981]" />
      <span>
        {etiqueta}
        {ayuda && <span className="block text-xs text-k-dim">{ayuda}</span>}
      </span>
    </label>
  );
}

export function BotonEnviar({ children, className = "btn-primary", pendiente = "Guardando…", name, value }: { children: ReactNode; className?: string; pendiente?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {pending ? pendiente : children}
    </button>
  );
}

/**
 * Botón que ejecuta una acción previa confirmación en un diálogo (RF-GEN-04).
 * Útil para eliminar, anular, revocar, rotar claves.
 */
export function BotonConfirmar({
  action,
  campos,
  titulo,
  mensaje,
  children,
  className = "btn-danger btn-sm",
  textoConfirmar = "Confirmar",
  peligro = true,
  conMotivo,
}: {
  action: Accion;
  campos: Record<string, string>;
  titulo: string;
  mensaje: ReactNode;
  children: ReactNode;
  className?: string;
  textoConfirmar?: string;
  peligro?: boolean;
  conMotivo?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [estado, dispatch] = useActionState(action, {});
  const router = useRouter();
  useEffect(() => {
    if (estado.ts && estado.ok) {
      setAbierto(false);
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.ts]);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>
        {children}
      </button>
      {abierto && (
        <Dialogo titulo={titulo} alCerrar={() => setAbierto(false)}>
          <form action={dispatch} className="space-y-4">
            {Object.entries(campos).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            <div className="text-sm text-k-muted">{mensaje}</div>
            {conMotivo && (
              <div>
                <label className="label" htmlFor="motivo-conf">
                  {conMotivo}
                </label>
                <input id="motivo-conf" name="motivo" className="input" autoFocus />
              </div>
            )}
            {estado.error && <p className="rounded-lg border border-k-danger/40 bg-k-danger/10 px-3 py-2 text-sm text-red-200">{estado.error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setAbierto(false)}>
                Cancelar
              </button>
              <BotonEnviar className={peligro ? "btn-danger" : "btn-primary"} pendiente="Procesando…">
                {textoConfirmar}
              </BotonEnviar>
            </div>
          </form>
        </Dialogo>
      )}
    </>
  );
}

/** Acción de un clic sin confirmación (ej.: marcar ítem, pausar monitor). */
export function BotonAccion({ action, campos, children, className = "btn-secondary btn-sm", titulo }: { action: Accion; campos: Record<string, string>; children: ReactNode; className?: string; titulo?: string }) {
  const [estado, dispatch] = useActionState(action, {});
  const router = useRouter();
  useEffect(() => {
    if (estado.ts) router.refresh();
    if (estado.error) alert(estado.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.ts]);
  return (
    <form action={dispatch} className="inline">
      {Object.entries(campos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <BotonEnviar className={className} pendiente="…">
        <span title={titulo}>{children}</span>
      </BotonEnviar>
    </form>
  );
}

export function Dialogo({ titulo, children, alCerrar, ancho = "max-w-md" }: { titulo: string; children: ReactNode; alCerrar: () => void; ancho?: string }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [alCerrar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={alCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`max-h-[92dvh] w-full ${ancho} overflow-y-auto rounded-t-2xl border border-k-border bg-k-card p-5 shadow-2xl sm:rounded-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="h2">{titulo}</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={alCerrar} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <CtxDialogo.Provider value={alCerrar}>{children}</CtxDialogo.Provider>
      </div>
    </div>
  );
}

/** Botón que abre un diálogo con contenido arbitrario (formularios de alta/edición). */
export function AbrirDialogo({ boton, titulo, children, className = "btn-primary", ancho }: { boton: ReactNode; titulo: string; children: ReactNode | ((cerrar: () => void) => ReactNode); className?: string; ancho?: string }) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = () => setAbierto(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>
        {boton}
      </button>
      {abierto && (
        <Dialogo titulo={titulo} alCerrar={cerrar} ancho={ancho}>
          {typeof children === "function" ? children(cerrar) : children}
        </Dialogo>
      )}
    </>
  );
}

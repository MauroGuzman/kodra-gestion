"use client";
import { useState } from "react";

export function FormContacto({ sello }: { sello: string }) {
  const [estado, setEstado] = useState<"idle" | "enviando" | "ok" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEstado("enviando");
    setError(null);
    setCampos({});
    const fd = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/web/contacto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(fd)) });
      const d = await r.json();
      if (d.ok) setEstado("ok");
      else {
        setEstado("error");
        setError(d.error ?? "No pudimos enviar tu consulta.");
        setCampos(d.campos ?? {});
      }
    } catch {
      setEstado("error");
      setError("No pudimos enviar tu consulta. Revisá tu conexión.");
    }
  }

  if (estado === "ok")
    return (
      <div role="status" className="rounded-2xl border border-k-brand/30 bg-k-brand/10 p-6">
        <p className="text-lg font-semibold text-k-mint">¡Gracias por escribirnos!</p>
        <p className="mt-1 text-sm text-k-muted">Recibimos tu consulta y te vamos a responder a la brevedad.</p>
      </div>
    );

  const Err = ({ k }: { k: string }) => (campos[k] ? <p className="mt-1 text-xs text-red-300">{campos[k]}</p> : null);
  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && (
        <p role="alert" className="rounded-lg border border-k-danger/40 bg-k-danger/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}
      <input type="hidden" name="sello" value={sello} />
      {/* Campo trampa: invisible para personas */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Sitio web
          <input type="text" name="sitio_web" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="c-nombre">
            Nombre *
          </label>
          <input id="c-nombre" name="nombre" className="input" required autoComplete="name" />
          <Err k="nombre" />
        </div>
        <div>
          <label className="label" htmlFor="c-email">
            Email *
          </label>
          <input id="c-email" name="email" type="email" className="input" required autoComplete="email" />
          <Err k="email" />
        </div>
        <div>
          <label className="label" htmlFor="c-tel">
            Teléfono
          </label>
          <input id="c-tel" name="telefono" className="input" autoComplete="tel" />
        </div>
        <div>
          <label className="label" htmlFor="c-emp">
            Empresa
          </label>
          <input id="c-emp" name="empresa" className="input" autoComplete="organization" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="c-msj">
          ¿En qué te podemos ayudar? *
        </label>
        <textarea id="c-msj" name="mensaje" className="input" rows={6} required />
        <Err k="mensaje" />
      </div>
      <button className="btn-primary px-5 py-2.5" disabled={estado === "enviando"}>
        {estado === "enviando" ? "Enviando…" : "Enviar consulta"}
      </button>
    </form>
  );
}

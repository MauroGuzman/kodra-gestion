import { KodraMark } from "@/components/Logo";

export default function AccesoPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.12),transparent_60%)]" />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <KodraMark size={72} />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              kodra<span className="text-k-mint">.</span> clientes
            </h1>
            <p className="text-sm text-k-muted">Portal privado de clientes</p>
          </div>
        </div>
        <div className="card-pad shadow-glow">{children}</div>
      </div>
    </main>
  );
}

/** Logo pequeño (cliente/proyecto) con iniciales de respaldo. */
export function LogoMini({ assetId, nombre, size = 32, publico = false }: { assetId?: string | null; nombre: string; size?: number; publico?: boolean }) {
  if (assetId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/assets/${publico ? "publico/" : ""}${assetId}`} alt="" width={size} height={size} className="shrink-0 rounded-lg bg-white/5 object-contain" style={{ width: size, height: size }} />;
  }
  const ini = nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className="flex shrink-0 items-center justify-center rounded-lg border border-k-border bg-k-card2 text-[11px] font-semibold text-k-muted" style={{ width: size, height: size }}>
      {ini}
    </span>
  );
}

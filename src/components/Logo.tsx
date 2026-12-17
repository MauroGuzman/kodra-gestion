/** Isotipo de Kodra: "k" blanca con bloque menta sobre círculo negro con halo verde sutil. */
export function KodraMark({ size = 32, halo = true, className = "" }: { size?: number; halo?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="Kodra">
      <defs>
        <radialGradient id="kodra-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#10B981" stopOpacity={halo ? 0.35 : 0} />
          <stop offset="70%" stopColor="#10B981" stopOpacity={halo ? 0.06 : 0} />
          <stop offset="100%" stopColor="#10B981" stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="49" fill="#0B0D0E" />
      <circle cx="50" cy="50" r="40" fill="url(#kodra-halo)" />
      <circle cx="50" cy="50" r="33" fill="none" stroke="#10B981" strokeOpacity={halo ? 0.28 : 0} strokeWidth="0.6" />
      <g transform="translate(18 18) scale(0.64)">
        <rect x="30" y="20" width="11" height="60" fill="#F8FAFC" />
        <polygon points="41,53 60,40 70.5,40 50,58 62.6,80 54.5,80 41,64" fill="#F8FAFC" />
        <rect x="63.5" y="70.2" width="14.8" height="9.8" fill="#1CE09A" />
      </g>
    </svg>
  );
}

export function KodraLogo({ size = 28, texto = true }: { size?: number; texto?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <KodraMark size={size} />
      {texto && <span className="text-[15px] font-semibold tracking-tight text-k-text">kodra<span className="text-k-mint">.</span></span>}
    </span>
  );
}

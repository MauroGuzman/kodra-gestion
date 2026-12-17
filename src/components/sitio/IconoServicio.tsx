const P: Record<string, string> = {
  globe: "M12 2a10 10 0 100 20 10 10 0 000-20zm0 0c2.5 2.7 3.8 6.1 3.8 10S14.5 19.3 12 22m0-20C9.5 4.7 8.2 8.1 8.2 12s1.3 7.3 3.8 10M2.5 9h19M2.5 15h19",
  cart: "M3 3h2l2.4 12.2a2 2 0 002 1.6h8.3a2 2 0 002-1.6L21 7H6M10 21a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z",
  phone: "M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zm3 17h2",
  code: "M8 8l-4 4 4 4m8-8l4 4-4 4M14 4l-4 16",
  spark: "M12 3v4m0 10v4M3 12h4m10 0h4M6.3 6.3l2.8 2.8m5.8 5.8l2.8 2.8m0-11.4l-2.8 2.8m-5.8 5.8l-2.8 2.8",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6l8-3zm-3 9l2 2 4-4",
};
export const ICONOS_SERVICIO = Object.keys(P);
export function IconoServicio({ nombre, className = "h-6 w-6" }: { nombre: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[nombre] ?? P.code} />
    </svg>
  );
}

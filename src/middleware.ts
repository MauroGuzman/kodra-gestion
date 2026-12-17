import { NextResponse, type NextRequest } from "next/server";

/**
 * Enrutamiento por dominio (RF-WEB-01 / RF-WEB-07):
 *  - Host público (PUBLIC_SITE_HOST) → se reescribe todo a /sitio/* y sólo se exponen
 *    las rutas públicas (formulario de contacto y activos publicados).
 *  - Host administrativo → panel, portal y APIs, siempre con noindex.
 */
const PUBLICO_PERMITIDO = [/^\/_next\//, /^\/icons\//, /^\/api\/web\//, /^\/api\/assets\/publico\//, /^\/favicon/, /^\/sitio-sw\.js$/];

function hostsPublicos(): string[] {
  return (process.env.PUBLIC_SITE_HOST ?? "kodra.localhost:3000")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function middleware(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").toLowerCase();
  const { pathname } = req.nextUrl;

  if (hostsPublicos().includes(host)) {
    if (pathname === "/robots.txt" || pathname === "/sitemap.xml") {
      const url = req.nextUrl.clone();
      url.pathname = `/sitio${pathname === "/robots.txt" ? "/robots-publico" : "/sitemap-publico"}`;
      return NextResponse.rewrite(url);
    }
    if (PUBLICO_PERMITIDO.some((r) => r.test(pathname))) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = pathname === "/" ? "/sitio" : `/sitio${pathname.startsWith("/sitio") ? pathname.slice(6) || "" : pathname}`;
    return NextResponse.rewrite(url);
  }

  // Dominio administrativo: nunca indexable.
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.headers.set("X-Frame-Options", pathname.startsWith("/sitio") ? "SAMEORIGIN" : "DENY");
  return res;
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!_next/static|_next/image).*)"],
};

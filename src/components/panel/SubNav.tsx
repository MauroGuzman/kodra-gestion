"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function SubNav({ items }: { items: Array<{ href: string; texto: string }> }) {
  const path = usePathname();
  const activo = items.reduce<string | null>((best, i) => ((path === i.href || path.startsWith(i.href + "/")) && (!best || i.href.length > best.length) ? i.href : best), null);
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-k-border bg-k-bg2 p-1">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={i.href === activo ? "tab-active" : "tab"}>
          {i.texto}
        </Link>
      ))}
    </nav>
  );
}

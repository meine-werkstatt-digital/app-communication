"use client";

import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Heute" },
  { href: "/train", label: "Training" },
  { href: "/event", label: "Event" },
  { href: "/missions", label: "Missionen" },
  { href: "/reflect", label: "Reflexion" },
  { href: "/daten", label: "Daten" },
];

/** Die Hauptnavigation. Sagt auch Vorleseprogrammen, wo man gerade ist. */
export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Hauptnavigation">
      {LINKS.map((l) => {
        const current = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <a key={l.href} href={l.href} aria-current={current ? "page" : undefined}>
            {l.label}
          </a>
        );
      })}
    </nav>
  );
}

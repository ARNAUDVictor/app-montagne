"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

const TABS = [["/", "Sorties", "carte"], ["/dashboard", "Dashboard", "dashboard"], ["/importer", "Importer", "importer"]] as const;

export function Tabs() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Principal">{TABS.map(([href, label, icon]) => (
      <Link key={href} href={href} aria-current={(href === "/" ? path === "/" || path.startsWith("/sorties/") : path === href) ? "page" : undefined}><Icon name={icon} />{label}</Link>
    ))}</nav>
  );
}

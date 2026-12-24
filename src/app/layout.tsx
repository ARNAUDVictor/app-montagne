import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Mes sorties", template: "%s – Mes sorties" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="fr"><body><header><nav aria-label="Principal"><Link href="/">Sorties</Link><Link href="/dashboard">Dashboard</Link></nav></header><main>{children}</main></body></html>;
}

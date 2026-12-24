import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { isLoggedIn } from "@/lib/session";
import { logoutAction } from "./connexion/actions";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Mes sorties", template: "%s – Mes sorties" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function Layout({ children }: { children: ReactNode }) {
  const inside = await isLoggedIn();
  return <html lang="fr"><body>{inside && <header><nav aria-label="Principal"><Link href="/">Sorties</Link><Link href="/dashboard">Dashboard</Link><form action={logoutAction}><button className="plain">Se déconnecter</button></form></nav></header>}<main>{children}</main></body></html>;
}

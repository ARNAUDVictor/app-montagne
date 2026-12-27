import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { isLoggedIn } from "@/lib/session";
import { logoutAction } from "./connexion/actions";
import { Icon, Logo } from "./icons";
import { Tabs } from "./tabs";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Mes sorties", template: "%s – Mes sorties" }, robots: { index: false, follow: false }, appleWebApp: { title: "Sorties" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#143d33" };

export default async function Layout({ children }: { children: ReactNode }) {
  const inside = await isLoggedIn();
  return (
    <html lang="fr"><body>
      {inside && <header className="top">
        <Link href="/" className="brand"><Logo />Mes sorties</Link>
        <Tabs />
        <form action={logoutAction}><button><Icon name="sortir" /><span>Se déconnecter</span></button></form>
      </header>}
      <main>{children}</main>
    </body></html>
  );
}

import { ImageResponse } from "next/og";
import { Logo } from "./icons";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Icône de l'écran d'accueil : l'iPhone n'accepte pas le SVG. */
export default function AppleIcon() {
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", padding: 26, background: "#143d33" }}><Logo size={128} /></div>, size);
}

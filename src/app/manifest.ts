import type { MetadataRoute } from "next";

/** Permet d'ajouter le site à l'écran d'accueil du téléphone. Lu sans connexion : rien de personnel ici. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mes sorties", short_name: "Sorties", lang: "fr", start_url: "/", display: "standalone", background_color: "#143d33", theme_color: "#143d33",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }, { src: "/apple-icon", sizes: "180x180", type: "image/png" }],
  };
}

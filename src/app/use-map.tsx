"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibre, RasterTileSource, StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

type Lib = typeof import("maplibre-gl");
export type Ready = { map: MapLibre; lib: Lib };
export type Position = [lon: number, lat: number];

const ign = (layer: string, format: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&STYLE=normal&TILEMATRIXSET=PM&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
const raster = (tiles: string, maxzoom: number) => ({ type: "raster" as const, tiles: [tiles], tileSize: 256, maxzoom, attribution: "© IGN – Géoplateforme" });
const PLAN = ign("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "image/png");
// Cartes IGN classiques, dont la TOP25. Au-delà du niveau 16 le service passe à un autre dessin : on agrandit la TOP25.
const top25 = (key: string) =>
  raster(`${ign("GEOGRAPHICALGRIDSYSTEMS.MAPS", "image/jpeg").replace("/wmts?", "/private/wmts?")}&apikey=${encodeURIComponent(key)}`, 16);
const style = (key: string | null): StyleSpecification => ({
  version: 8,
  sources: {
    plan: key ? top25(key) : raster(PLAN, 19),
    photo: raster(ign("ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg"), 19),
    slopes: raster(ign("GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN", "image/png"), 16),
  },
  layers: [
    { id: "plan", type: "raster", source: "plan" },
    { id: "photo", type: "raster", source: "photo", layout: { visibility: "none" } },
    { id: "slopes", type: "raster", source: "slopes", layout: { visibility: "none" }, paint: { "raster-opacity": 0.55 } },
  ],
});

// La métropole, Corse comprise.
const FRANCE: [number, number, number, number] = [-5.2, 41.3, 9.6, 51.1];

export function fit({ map, lib }: Ready, positions: Position[], animate = false) {
  if (!positions.length) return;
  const bounds = new lib.LngLatBounds(positions[0], positions[0]);
  for (const p of positions) bounds.extend(p);
  map.fitBounds(bounds, { padding: { top: 72, right: 72, bottom: 44, left: 36 }, maxZoom: 15, animate });
}

const FRENCH = {
  "CooperativeGesturesHandler.WindowsHelpText": "Ctrl + molette pour zoomer", "CooperativeGesturesHandler.MacHelpText": "⌘ + molette pour zoomer",
  "CooperativeGesturesHandler.MobileHelpText": "Déplace la carte avec deux doigts", "FullscreenControl.Enter": "Plein écran", "FullscreenControl.Exit": "Quitter le plein écran",
  "NavigationControl.ZoomIn": "Zoomer", "NavigationControl.ZoomOut": "Dézoomer", "NavigationControl.ResetBearing": "Remettre le nord en haut",
  "Popup.Close": "Fermer", "AttributionControl.ToggleAttribution": "Afficher les sources",
};

/** `ignKey` : clé IGN personnelle pour la TOP25. Sans elle, ou si l'IGN la refuse, le fond est le Plan IGN. */
export function useMap(ignKey: string | null) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [slopes, setSlopes] = useState(false);

  useEffect(() => {
    let map: MapLibre | undefined, gone = false;
    import("maplibre-gl").then((lib) => {
      if (gone || !container.current) return;
      lib.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const m = map = new lib.Map({
        container: container.current, style: style(ignKey), bounds: FRANCE, fitBoundsOptions: { padding: 16 }, maxZoom: 18,
        // À la souris, la molette seule zoome. Au doigt, il en faut deux, sinon la carte bloquerait le défilement de la page.
        locale: FRENCH, cooperativeGestures: window.matchMedia("(pointer: coarse)").matches,
      });
      m.addControl(new lib.NavigationControl());
      m.addControl(new lib.FullscreenControl());
      m.addControl(new lib.ScaleControl());
      if (ignKey) {
        const onError = (e: object) => {
          const { sourceId, error } = e as { sourceId?: string; error?: { status?: number } };
          if (gone || sourceId !== "plan" || (error?.status !== 401 && error?.status !== 403)) return;
          m.off("error", onError);
          setRefused(true);
          m.getSource<RasterTileSource>("plan")?.setTiles([PLAN]);
        };
        m.on("error", onError);
      }
      m.once("load", () => !gone && setReady({ map: m, lib }));
    }).catch(() => !gone && setFailed(true));
    return () => { gone = true; map?.remove(); setReady(null); };
  }, [ignKey]);

  useEffect(() => {
    if (!ready) return;
    const show = (id: string, on: boolean) => ready.map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show("plan", !photo); show("photo", photo); show("slopes", slopes);
  }, [ready, photo, slopes]);

  const view = (
    <div className="map">
      <div ref={container}>
        <div className="layers">
          <div role="group" aria-label="Fond de carte">
            <button type="button" aria-pressed={!photo} onClick={() => setPhoto(false)}>{ignKey && !refused ? "TOP25" : "Plan IGN"}</button>
            <button type="button" aria-pressed={photo} onClick={() => setPhoto(true)}>Photo</button>
          </div>
          <button type="button" aria-pressed={slopes} onClick={() => setSlopes(!slopes)}>Pentes &gt; 30°</button>
        </div>
      </div>
      {refused && <p className="alert" role="alert">L'IGN a refusé la clé de la carte TOP25. Le Plan IGN est affiché à la place.</p>}
      {failed && <p className="alert" role="alert">La carte n'a pas pu s'afficher dans ce navigateur.</p>}
    </div>
  );
  return { ready, view };
}

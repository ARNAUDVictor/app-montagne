"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibre, StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

type Lib = typeof import("maplibre-gl");
export type Ready = { map: MapLibre; lib: Lib };
export type Position = [lon: number, lat: number];

const ign = (layer: string, format: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&STYLE=normal&TILEMATRIXSET=PM&LAYER=${layer}&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
const raster = (tiles: string, maxzoom: number) => ({ type: "raster" as const, tiles: [tiles], tileSize: 256, maxzoom, attribution: "© IGN – Géoplateforme" });
const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    plan: raster(ign("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "image/png"), 19),
    photo: raster(ign("ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg"), 19),
    slopes: raster(ign("GEOGRAPHICALGRIDSYSTEMS.SLOPES.MOUNTAIN", "image/png"), 16),
  },
  layers: [
    { id: "plan", type: "raster", source: "plan" },
    { id: "photo", type: "raster", source: "photo", layout: { visibility: "none" } },
    { id: "slopes", type: "raster", source: "slopes", layout: { visibility: "none" }, paint: { "raster-opacity": 0.55 } },
  ],
};

export function fit({ map, lib }: Ready, positions: Position[], animate = false) {
  if (!positions.length) return;
  const bounds = new lib.LngLatBounds(positions[0], positions[0]);
  for (const p of positions) bounds.extend(p);
  map.fitBounds(bounds, { padding: 48, maxZoom: 15, animate });
}

export function useMap() {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [slopes, setSlopes] = useState(false);

  useEffect(() => {
    let map: MapLibre | undefined, gone = false;
    import("maplibre-gl").then((lib) => {
      if (gone || !container.current) return;
      lib.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const m = map = new lib.Map({ container: container.current, style: STYLE, center: [2.5, 46.5], zoom: 5, maxZoom: 18, cooperativeGestures: true });
      m.addControl(new lib.NavigationControl());
      m.addControl(new lib.ScaleControl());
      m.once("load", () => !gone && setReady({ map: m, lib }));
    }).catch(() => !gone && setFailed(true));
    return () => { gone = true; map?.remove(); setReady(null); };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const show = (id: string, on: boolean) => ready.map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show("plan", !photo); show("photo", photo); show("slopes", slopes);
  }, [ready, photo, slopes]);

  const view = (
    <>
      <div className="controls">
        <label>Fond
          <select value={photo ? "photo" : "plan"} onChange={(e) => setPhoto(e.target.value === "photo")}>
            <option value="plan">Plan IGN</option><option value="photo">Photos aériennes</option>
          </select>
        </label>
        <label><input type="checkbox" checked={slopes} onChange={(e) => setSlopes(e.target.checked)} />Pentes à plus de 30°</label>
      </div>
      {failed && <p role="alert">La carte n'a pas pu s'afficher dans ce navigateur.</p>}
      <div className="map"><div ref={container} /></div>
    </>
  );
  return { ready, view };
}

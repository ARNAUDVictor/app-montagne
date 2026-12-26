"use client";

import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { fit, useMap, type Position } from "./use-map";

type Item = { id: number; name: string; date: string; color: string; line: Position[] };

export function OverviewMap({ items, sport, ignKey }: { items: Item[]; sport: string | null; ignKey: string | null }) {
  const { ready, view } = useMap(ignKey);
  const router = useRouter();
  const framed = useRef(sport);

  useEffect(() => {
    if (!ready) return;
    const { map, lib } = ready;
    map.addSource("outings", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const layout = { "line-join": "round", "line-cap": "round" } as const;
    map.addLayer({ id: "casing", type: "line", source: "outings", layout, paint: { "line-color": "#fff", "line-width": 6 } });
    map.addLayer({ id: "lines", type: "line", source: "outings", layout, paint: { "line-color": ["get", "color"], "line-width": 3 } });
    // Couche large et invisible : une ligne de 3 px est difficile à toucher.
    map.addLayer({ id: "hit", type: "line", source: "outings", layout, paint: { "line-width": 20, "line-opacity": 0 } });
    map.on("mouseenter", "hit", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "hit", () => { map.getCanvas().style.cursor = ""; });
    map.on("click", "hit", (e: MapLayerMouseEvent) => {
      const box = document.createElement("div");
      const found = new Map((e.features ?? []).map((f) => [f.properties.id as number, f.properties]));
      for (const p of [...found.values()].slice(0, 8)) {
        const row = document.createElement("div"), link = document.createElement("a");
        link.href = `/sorties/${p.id}`;
        link.textContent = p.name;
        link.addEventListener("click", (ev) => { ev.preventDefault(); router.push(link.pathname); });
        row.append(link, `, ${p.date}`);
        box.append(row);
      }
      new lib.Popup().setLngLat(e.lngLat).setDOMContent(box).addTo(map);
    });
  }, [ready, router]);

  useEffect(() => {
    if (!ready) return;
    (ready.map.getSource("outings") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: items.map(({ line, ...properties }) => ({ type: "Feature", properties, geometry: { type: "LineString", coordinates: line } })),
    });
    // À l'ouverture la carte reste sur la France ; elle se cadre sur les sorties quand on change de sport.
    if (framed.current === sport) return;
    framed.current = sport;
    fit(ready, items.flatMap((i) => i.line));
  }, [ready, items, sport]);

  return view;
}

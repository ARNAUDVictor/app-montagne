"use client";

import type { Marker } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { fit, useMap, type Position } from "@/app/use-map";
import { fmtKm, fmtM } from "@/lib/format";
import type { Sample } from "@/lib/track";
import { Profile } from "./profile";

type Point = { id: number; kind: string; name: string; lat: number; lon: number; altM: number | null };
type Photo = { id: number; name: string; lat: number; lon: number };

export function OutingView({ samples, points, photos, color, ignKey }: { samples: Sample[]; points: Point[]; photos: Photo[]; color: string; ignKey: string | null }) {
  const { ready, view } = useMap(ignKey);
  const [cursor, setCursor] = useState<number | null>(null);
  const marker = useRef<Marker | null>(null);
  // La page se rafraîchit après chaque ajout : ces clés évitent de tout redessiner quand rien n'a changé.
  const trackKey = JSON.stringify(samples.map((s) => [s.lon, s.lat]));
  const pinsKey = JSON.stringify([points, photos]);
  const line = useMemo(() => JSON.parse(trackKey) as Position[], [trackKey]);

  useEffect(() => {
    if (!ready || line.length < 2) return;
    const { map } = ready;
    map.addSource("track", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } } });
    const layout = { "line-join": "round", "line-cap": "round" } as const;
    map.addLayer({ id: "casing", type: "line", source: "track", layout, paint: { "line-color": "#fff", "line-width": 7 } });
    map.addLayer({ id: "track", type: "line", source: "track", layout, paint: { "line-color": color, "line-width": 4 } });
    return () => { if (map.style) for (const id of ["track", "casing"]) if (map.getLayer(id)) map.removeLayer(id); if (map.style && map.getSource("track")) map.removeSource("track"); };
  }, [ready, line, color]);

  useEffect(() => {
    if (!ready) return;
    const { map, lib } = ready;
    const [pts, pics] = JSON.parse(pinsKey) as [Point[], Photo[]];
    const pin = (className: string, label: string, at: Position, content: Node[], offset?: [number, number]) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = className;
      el.setAttribute("aria-label", label);
      const box = document.createElement("div");
      box.append(...content);
      const m = new lib.Marker({ element: el, offset }).setLngLat(at).setPopup(new lib.Popup({ offset: 18, maxWidth: "260px" }).setDOMContent(box)).addTo(map);
      return { el, m };
    };
    const made = pts.map((p) => {
      const title = document.createElement("strong");
      title.textContent = p.name;
      const { m } = pin(`pin ${p.kind === "tir" ? "tir" : ""}`, p.name, [p.lon, p.lat], [title, p.altM === null ? "" : `, ${fmtM(p.altM)}`].map((n) => typeof n === "string" ? document.createTextNode(n) : n));
      return m;
    });
    for (const p of pics) {
      const link = document.createElement("a"), img = document.createElement("img");
      link.href = `/photos/${p.id}?original`; link.target = "_blank";
      img.src = `/photos/${p.id}`; img.alt = p.name;
      link.append(img);
      // Décalée pour ne pas cacher le point auquel elle est liée.
      const { el, m } = pin("pin photo", `Photo ${p.name}`, [p.lon, p.lat], [link], [0, -30]);
      el.style.backgroundImage = `url(/photos/${p.id})`;
      made.push(m);
    }
    return () => made.forEach((m) => m.remove());
  }, [ready, pinsKey]);

  useEffect(() => {
    if (!ready) return;
    const [pts, pics] = JSON.parse(pinsKey) as [Point[], Photo[]];
    fit(ready, [...line, ...[...pts, ...pics].map((p): Position => [p.lon, p.lat])]);
  }, [ready, line, pinsKey]);

  useEffect(() => {
    if (!ready) return;
    const s = cursor === null ? undefined : samples[cursor];
    if (!s) { marker.current?.remove(); marker.current = null; return; }
    if (!marker.current) {
      const el = document.createElement("div");
      el.className = "cursor";
      marker.current = new ready.lib.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(ready.map);
    } else marker.current.setLngLat([s.lon, s.lat]);
  }, [ready, cursor, samples]);

  if (!samples.length && !points.length && !photos.length) return <p className="card muted">Cette sortie n'a pas de trace.</p>;
  return (
    <div className="stage">
      <div className="where">{view}</div>
      {samples.length > 0 && <Profile samples={samples} cursor={cursor} onCursor={setCursor}
        summary={`Profil d'altitude sur ${fmtKm(samples.at(-1)!.dist)}`} />}
    </div>
  );
}

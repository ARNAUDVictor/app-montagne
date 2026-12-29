"use client";

import type { MapMouseEvent, Marker } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { fit, useMap, type Position } from "@/app/use-map";
import { animalIcon, ANIMALS, type Animal } from "@/lib/animals";
import { fmtKm, fmtM } from "@/lib/format";
import { plural } from "@/lib/state";
import type { Sample } from "@/lib/track";
import { NewPoint } from "./new-point";
import { Profile } from "./profile";

type Point = { id: number; kind: string; animal: Animal | null; name: string; lat: number; lon: number; altM: number | null };
type Photo = { id: number; pointId: number | null; name: string; lat: number; lon: number };
type Shot = { id: number; from: Position; to: Position; distanceM: number };

export function OutingView({ activityId, kinds, weapons, samples, points, shots, photos, color, ignKey }: { activityId: number; kinds: [string, string][]; weapons: string[]; samples: Sample[]; points: Point[]; shots: Shot[]; photos: Photo[]; color: string; ignKey: string | null }) {
  const { ready, view } = useMap(ignKey);
  const [cursor, setCursor] = useState<number | null>(null);
  const [placing, setPlacing] = useState(false);
  const [spot, setSpot] = useState<Position | null>(null);
  const draft = useRef<Marker | null>(null);
  const framed = useRef("");
  const marker = useRef<Marker | null>(null);
  // La page se rafraîchit après chaque ajout : ces clés évitent de tout redessiner quand rien n'a changé.
  const trackKey = JSON.stringify(samples.map((s) => [s.lon, s.lat]));
  const pinsKey = JSON.stringify([points, photos]);
  const shotsKey = JSON.stringify(shots);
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
    const pin = (className: string, label: string, at: Position, content: Node[]) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = className;
      el.setAttribute("aria-label", label);
      const box = document.createElement("div");
      box.append(...content);
      const m = new lib.Marker({ element: el }).setLngLat(at).setPopup(new lib.Popup({ offset: 18, maxWidth: "260px" }).setDOMContent(box)).addTo(map);
      return { el, m };
    };
    const picture = (p: Photo) => {
      const link = document.createElement("a"), img = document.createElement("img");
      link.href = `/photos/${p.id}?original`; link.target = "_blank";
      img.src = `/photos/${p.id}`; img.alt = p.name; img.loading = "lazy";
      link.append(img);
      return link;
    };
    const made = pts.map((p) => {
      const title = document.createElement("strong");
      title.textContent = p.name;
      const linked = pics.filter((f) => f.pointId === p.id);
      const about = [p.animal && ANIMALS[p.animal], p.altM === null ? null : fmtM(p.altM)].filter(Boolean).map((t) => `, ${t}`).join("");
      const label = [p.name, p.animal && ANIMALS[p.animal], linked.length && plural(linked.length, "photo", "photos")].filter(Boolean).join(", ");
      // Un point de tir garde son viseur, même si un animal y avait été noté.
      const icon = p.kind === "tir" ? null : p.animal;
      const { el, m } = pin(`pin ${icon ? "animal" : p.kind === "tir" ? "tir" : ""}`, label, [p.lon, p.lat], [title, document.createTextNode(about), ...linked.map(picture)]);
      if (icon) el.style.backgroundImage = `url(${animalIcon(icon)})`;
      if (linked.length) {
        const count = document.createElement("span");
        count.className = "count"; count.textContent = String(linked.length);
        el.append(count);
      }
      return m;
    });
    const placed = new Set(pts.map((p) => p.id));
    for (const p of pics) {
      if (p.pointId !== null && placed.has(p.pointId)) continue;
      const { el, m } = pin("pin photo", `Photo ${p.name}`, [p.lon, p.lat], [picture(p)]);
      el.style.backgroundImage = `url(/photos/${p.id})`;
      made.push(m);
    }
    return () => made.forEach((m) => m.remove());
  }, [ready, pinsKey]);

  useEffect(() => {
    const list = JSON.parse(shotsKey) as Shot[];
    if (!ready || !list.length) return;
    const { map, lib } = ready;
    map.addSource("shots", { type: "geojson", data: { type: "FeatureCollection", features: list.map((s) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [s.from, s.to] } })) } });
    map.addLayer({ id: "shots-casing", type: "line", source: "shots", paint: { "line-color": "#fff", "line-width": 5 } });
    map.addLayer({ id: "shots", type: "line", source: "shots", paint: { "line-color": "#c22f30", "line-width": 2.5, "line-dasharray": [3, 2] } });
    const labels = list.map((s) => {
      const el = document.createElement("div");
      el.className = "range"; el.textContent = fmtM(s.distanceM);
      return new lib.Marker({ element: el }).setLngLat([(s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2]).addTo(map);
    });
    // De loin, la distance cacherait les deux points.
    const declutter = () => list.forEach((s, i) => {
      const a = map.project(s.from), b = map.project(s.to);
      labels[i].getElement().style.visibility = Math.hypot(a.x - b.x, a.y - b.y) < 130 ? "hidden" : "";
    });
    declutter();
    map.on("zoom", declutter);
    return () => {
      map.off("zoom", declutter);
      labels.forEach((m) => m.remove());
      if (!map.style) return;
      for (const id of ["shots", "shots-casing"]) if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource("shots")) map.removeSource("shots");
    };
  }, [ready, shotsKey]);

  useEffect(() => {
    if (!ready) return;
    // Ajouter un point ne doit pas déplacer la carte sous le doigt.
    if (placing && framed.current === trackKey) return;
    framed.current = trackKey;
    const [pts, pics] = JSON.parse(pinsKey) as [Point[], Photo[]];
    fit(ready, [...line, ...[...pts, ...pics].map((p): Position => [p.lon, p.lat])]);
  }, [ready, line, pinsKey]);

  useEffect(() => {
    if (!ready || !placing) return;
    const { map } = ready, canvas = map.getCanvas();
    const place = (e: MapMouseEvent) => setSpot([e.lngLat.lng, e.lngLat.lat]);
    map.on("click", place);
    canvas.style.cursor = "crosshair";
    return () => { map.off("click", place); canvas.style.cursor = ""; };
  }, [ready, placing]);

  useEffect(() => {
    if (!ready) return;
    if (!spot) { draft.current?.remove(); draft.current = null; return; }
    if (draft.current) { draft.current.setLngLat(spot); return; }
    const m = draft.current = new ready.lib.Marker({ color: "#ffd02e", scale: 1.3, draggable: true }).setLngLat(spot).addTo(ready.map);
    m.on("dragend", () => { const { lng, lat } = m.getLngLat(); setSpot([lng, lat]); });
  }, [ready, spot]);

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

  return (
    <div className="stage">
      <div className="where">{view}</div>
      {!placing ? <div className="place"><button type="button" disabled={!ready} onClick={() => setPlacing(true)}>Ajouter un point</button>{!samples.length && <span className="muted">Cette sortie n'a pas de trace.</span>}</div>
        : <NewPoint activityId={activityId} at={spot} kinds={kinds} weapons={weapons} firing={points.filter((p) => p.kind === "tir")} onSaved={() => setSpot(null)} onClose={() => { setSpot(null); setPlacing(false); }} />}
      {samples.length > 0 && <Profile samples={samples} cursor={cursor} onCursor={setCursor}
        summary={`Profil d'altitude sur ${fmtKm(samples.at(-1)!.dist)}`} />}
    </div>
  );
}

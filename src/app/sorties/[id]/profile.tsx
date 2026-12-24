"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { fmtKm, fmtM } from "@/lib/format";
import type { Sample } from "@/lib/track";

const H = 176, LEFT = 52, RIGHT = 12, TOP = 10, BOTTOM = 24;
function ticks(min: number, max: number, count: number) {
  const raw = (max - min) / count || 1, unit = 10 ** Math.floor(Math.log10(raw));
  const step = unit * ([1, 2, 5].find((m) => m * unit >= raw) ?? 10);
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
  return out;
}

export function Profile({ samples, cursor, onCursor, summary }: {
  samples: Sample[]; cursor: number | null; onCursor: (i: number | null) => void; summary: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(200, e.contentRect.width)));
    if (svg.current) watch.observe(svg.current);
    return () => watch.disconnect();
  }, []);

  const pts = useMemo(() => samples.flatMap((s, i) => (s.alt === null ? [] : [{ i, dist: s.dist, alt: s.alt }])), [samples]);
  const total = pts.at(-1)?.dist ?? 0;
  if (pts.length < 2 || !total) return null;
  let min = Infinity, max = -Infinity;
  for (const p of pts) { min = Math.min(min, p.alt); max = Math.max(max, p.alt); }
  // Au moins 100 m d'amplitude, sinon une sortie plate ressemble à une montagne.
  const pad = Math.max((max - min) * 0.08, (100 - (max - min)) / 2);
  const lo = min - pad, hi = max + pad;
  const x = (d: number) => LEFT + (d / total) * (width - LEFT - RIGHT);
  const y = (a: number) => TOP + ((hi - a) / (hi - lo)) * (H - TOP - BOTTOM);
  const path = pts.map((p, k) => `${k ? "L" : "M"}${x(p.dist).toFixed(1)},${y(p.alt).toFixed(1)}`).join("");

  const at = cursor === null ? -1 : pts.findIndex((p) => p.i === cursor);
  const current = pts[at];
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = ((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT)) * total;
    let a = 0, b = pts.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (pts[m].dist < d) a = m; else b = m; }
    onCursor(pts[d - pts[a].dist < pts[b].dist - d ? a : b].i);
  };
  const key = (e: KeyboardEvent) => {
    const jump = Math.max(1, Math.round(pts.length / 50));
    const next = { ArrowRight: at + jump, ArrowLeft: at - jump, Home: 0, End: pts.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onCursor(pts[Math.max(0, Math.min(pts.length - 1, next))].i);
  };
  return (
    <div className="profile">
      <output>{current ? <><strong>{fmtM(current.alt)}</strong> <span className="muted">à {fmtKm(current.dist)}</span></> : <span className="muted">Altitude (m) selon la distance (km)</span>}</output>
      <svg ref={svg} viewBox={`0 0 ${width} ${H}`} role="slider" tabIndex={0} aria-label={summary}
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={current?.dist ?? 0} aria-valuetext={current ? `${fmtM(current.alt)} à ${fmtKm(current.dist)}` : `De ${fmtM(min)} à ${fmtM(max)}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => onCursor(null)} onKeyDown={key} onBlur={() => onCursor(null)}>
        {ticks(lo, hi, 4).map((v) => <g key={v}><line className="grid" x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{v.toLocaleString("fr-FR")}</text></g>)}
        {ticks(0, total / 1000, width < 500 ? 4 : 8).map((v) => <text key={v} x={x(v * 1000)} y={H - 6} textAnchor={x(v * 1000) > width - 24 ? "end" : "middle"}>{v.toLocaleString("fr-FR")}</text>)}
        <path className="area" d={`${path}L${x(total)},${H - BOTTOM}L${x(pts[0].dist)},${H - BOTTOM}Z`} />
        <path className="line" d={path} />
        {current && <><line className="hair" x1={x(current.dist)} x2={x(current.dist)} y1={TOP} y2={H - BOTTOM} /><circle className="dot" r={5} cx={x(current.dist)} cy={y(current.alt)} /></>}
      </svg>
    </div>
  );
}

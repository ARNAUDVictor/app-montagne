"use client";

import { useEffect, useRef, useState } from "react";
import { MEASURES, type Measure } from "@/lib/measures";
import { SPORTS, type Sport } from "@/lib/sports";
import { ticks } from "@/lib/ticks";

export type Bar = { key: string; short: string; long: string; total: number; parts: { sport: Sport; value: number }[] };
const LEFT = 48, TOP = 12, BOTTOM = 26, GAP = 2;

/** Segment du haut : coins arrondis en haut seulement. */
function topRounded(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function Bars({ bars, measure }: { bars: Bar[]; measure: Measure }) {
  const m = MEASURES[measure];
  const svg = useRef<SVGSVGElement>(null);
  const [{ width, H }, setSize] = useState({ width: 900, H: 260 });
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ width: Math.max(240, e.contentRect.width), H: Math.max(200, e.contentRect.height) }));
    if (svg.current) watch.observe(svg.current);
    return () => watch.disconnect();
  }, []);

  const top = Math.max(...bars.map((b) => b.total)) / m.unit || 1;
  const steps = ticks(0, top, 4, measure === "sorties" ? 1 : 0);
  const step = steps[1] ?? top;
  const max = Math.ceil(top / step - 1e-9) * step;
  if (steps.at(-1)! < max) steps.push(max);
  const band = (width - LEFT) / bars.length, w = Math.min(44, band * 0.62);
  const y = (v: number) => TOP + (1 - v / max) * (H - TOP - BOTTOM);
  const every = Math.ceil(44 / band);
  const shown = active === null ? undefined : bars[active];
  return (
    <div className="bars">
      <svg ref={svg} viewBox={`0 0 ${width} ${H}`} role="group" aria-label={`${m.label} par période`} onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}>
        {steps.map((v) => <g key={v} aria-hidden="true"><line className="grid" x1={LEFT} x2={width} y1={y(v)} y2={y(v)} /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{v.toLocaleString("fr-FR")}</text></g>)}
        {bars.map((b, i) => {
          const x = LEFT + band * i + (band - w) / 2;
          let base = 0;
          return (
            <g key={b.key} className={active !== null && active !== i ? "dim" : undefined} role="img" tabIndex={0} aria-label={`${b.long} : ${m.format(b.total)}`}
              onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
              <rect className="hit" x={LEFT + band * i} y={0} width={band} height={H} />
              {b.parts.map((p, k) => {
                const from = y(base / m.unit); base += p.value;
                const to = y(base / m.unit), last = k === b.parts.length - 1;
                const h = Math.max(1, from - to - (k ? GAP : 0));
                return <path key={p.sport} style={{ fill: `var(--sport-${p.sport})` }} d={last ? topRounded(x, to, w, h) : `M${x},${to}h${w}v${h}h${-w}Z`} />;
              })}
              {(bars.length - 1 - i) % every === 0 && <text aria-hidden="true" x={Math.min(LEFT + band * (i + 0.5), width - 24)} y={H - 6} textAnchor="middle">{b.short}</text>}
            </g>
          );
        })}
      </svg>
      {shown && (
        <div className="tip" style={{ left: `clamp(0px, ${LEFT + band * (active! + 0.5) - 100}px, ${Math.max(0, width - 200)}px)` }}>
          <strong>{m.format(shown.total)}</strong><span className="muted">{shown.long}</span>
          {shown.parts.length > 1 && [...shown.parts].reverse().map((p) => (
            <div key={p.sport}><span className="dot" style={{ background: `var(--sport-${p.sport})` }} /><strong>{m.format(p.value)}</strong> {SPORTS[p.sport]}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Graduations rondes (1, 2 ou 5 × 10ⁿ) comprises entre min et max. */
export function ticks(min: number, max: number, count: number, minStep = 0): number[] {
  const raw = Math.max((max - min) / count || 1, minStep), unit = 10 ** Math.floor(Math.log10(raw));
  const step = unit * ([1, 2, 5].find((m) => m * unit >= raw * 0.999) ?? 10);
  return Array.from({ length: Math.floor(max / step + 1e-9) - Math.ceil(min / step - 1e-9) + 1 }, (_, i) => (Math.ceil(min / step - 1e-9) + i) * step);
}

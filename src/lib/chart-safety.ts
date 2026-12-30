export type SafeCandle = { o: number; h: number; l: number; c: number };
export function validCandles(rows: unknown): SafeCandle[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is SafeCandle => row != null && typeof row === "object" &&
    [row.o, row.h, row.l, row.c].every(value => typeof value === "number" && Number.isFinite(value) && value > 0) &&
    row.h >= Math.max(row.o, row.c) && row.l <= Math.min(row.o, row.c));
}
export function validPrices(rows: unknown): number[] {
  return Array.isArray(rows) ? rows.filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0) : [];
}
/**
 * When a provider returns no history, rebuild coarse candles from the quoted
 * percentage changes (7d → 24h → 1h → now). Uses only reported values; a quote
 * with no usable change data yields no candles rather than invented movement.
 */
export function changeCandles(price: unknown, changes: { d7?: number | null | undefined; h24?: number | null | undefined; h1?: number | null | undefined }): SafeCandle[] {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return [];
  const anchor = (pct: number | null | undefined) => typeof pct === "number" && Number.isFinite(pct) && pct > -100 ? price / (1 + pct / 100) : undefined;
  const points = [anchor(changes.d7), anchor(changes.h24), anchor(changes.h1)].filter((v): v is number => v !== undefined && Number.isFinite(v) && v > 0);
  if (!points.length) return [];
  points.push(price);
  return points.slice(1).map((c, i) => { const o = points[i] ?? c; return { o, c, h: Math.max(o, c), l: Math.min(o, c) }; });
}

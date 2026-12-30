import { describe, expect, it } from "vitest";
import { validCandles, validPrices } from "@/lib/chart-safety";
describe("safe chart inputs", () => {
  it("keeps actual valid candles and rejects geometry-poisoning rows", () => {
    const real = { o: 10, h: 13, l: 9, c: 12 };
    expect(validCandles([null, real, { ...real, h: Infinity }, { ...real, l: 11 }, { ...real, c: NaN }])).toEqual([real]);
    expect(validCandles({ error: "unavailable" })).toEqual([]);
  });
  it("preserves available closing history without inventing missing values", () => {
    expect(validPrices([10, null, 0, NaN, 12, Infinity])).toEqual([10, 12]);
  });
});
import { changeCandles } from "@/lib/chart-safety";
describe("charts without provider history", () => {
  it("rebuilds candles from reported 7d/24h/1h changes ending at the live price", () => {
    const rows = changeCandles(110, { d7: 10, h24: 0, h1: 0 });
    expect(rows).toHaveLength(3);
    expect(rows[0]?.o).toBeCloseTo(100);
    expect(rows.at(-1)?.c).toBe(110);
  });
  it("returns nothing when no change data exists", () => {
    expect(changeCandles(5, {})).toEqual([]);
    expect(changeCandles(0, { d7: 3 })).toEqual([]);
  });
});

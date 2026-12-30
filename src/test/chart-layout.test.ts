import { describe, expect, it } from "vitest";
import { ATLAS_LAYOUT, atlasPosition, featuredPosition } from "@/lib/chart-layout";

describe("Continuous chart gallery", () => {
  it("gives all 2000 charts a distinct finite position without dropping any", () => {
    const positions = Array.from({ length: 2000 }, (_, index) => atlasPosition(index, index < 1000 ? -1 : 1));
    expect(positions).toHaveLength(2000);
    expect(new Set(positions.map((p) => p.join(","))).size).toBe(2000);
    expect(positions.every((p) => p.every(Number.isFinite))).toBe(true);
  });
  it("reserves horizontal and vertical clearance between transparent chart faces", () => {
    const first = atlasPosition(0, -1);
    const next = atlasPosition(1, -1);
    const tier = atlasPosition(ATLAS_LAYOUT.columns, -1);
    expect(next[0] - first[0]).toBeGreaterThan(ATLAS_LAYOUT.width + 1);
    expect(tier[1] - first[1]).toBeGreaterThan(ATLAS_LAYOUT.height + 1);
    expect(atlasPosition(40, -1)[2]).toBe(first[2] - 18);
  });
  it("keeps the green and red galleries separated by a central aisle", () => {
    const green = atlasPosition(9, -1);
    const red = atlasPosition(0, 1);
    expect(red[0] - green[0] - ATLAS_LAYOUT.width).toBeGreaterThan(10);
  });
  it("separates all eight featured charts without changing their transparent presentation", () => {
    const positions = Array.from({ length: 8 }, (_, index) => featuredPosition(index));
    expect(new Set(positions.map((p) => p.join(","))).size).toBe(8);
    expect(positions[3]?.[0]).toBeCloseTo(14.7);
    expect(positions[4]?.[1]).toBeCloseTo(3.8);
  });
});
import { stableOrder } from "@/lib/chart-layout";
describe("stable chart placement", () => {
  it("keeps shown charts in place when a re-sorted batch adds new tokens", () => {
    const seen = new Map<string, number>();
    stableOrder([{ id: "btc" }, { id: "eth" }, { id: "sol" }], seen);
    const next = stableOrder([{ id: "new" }, { id: "sol" }, { id: "btc" }, { id: "eth" }], seen);
    expect(next.map((c) => c.id)).toEqual(["btc", "eth", "sol", "new"]);
  });
});

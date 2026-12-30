/** Shared spatial dimensions keep chart faces, aisles, and hit targets aligned. */
export const ATLAS_LAYOUT = {
  columns: 10,
  tiers: 4,
  width: 3.8,
  height: 1.9,
  columnPitch: 5.8,
  tierPitch: 3.6,
  bayPitch: 18,
  districtX: 34,
  frontZ: -38,
  baseY: 2.8,
} as const;

export function atlasPosition(index: number, side: -1 | 1): [number, number, number] {
  const { columns, tiers, columnPitch, tierPitch, bayPitch, districtX, frontZ, baseY } = ATLAS_LAYOUT;
  const bay = Math.floor(index / (columns * tiers));
  const tier = Math.floor(index / columns) % tiers;
  const column = index % columns;
  return [side * districtX + (column - (columns - 1) / 2) * columnPitch, baseY + tier * tierPitch, frontZ - bay * bayPitch];
}

export function featuredPosition(index: number): [number, number, number] {
  return [((index % 4) - 1.5) * 9.8, 7.6 - Math.floor(index / 4) * 3.8, 5];
}
/** Charts keep the spot they were first shown in; new ids append after every known id. */
export function stableOrder<T extends { id: string }>(items: T[], seen: Map<string, number>): T[] {
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, seen.size);
  return [...items].sort((a, b) => (seen.get(a.id) ?? 0) - (seen.get(b.id) ?? 0));
}

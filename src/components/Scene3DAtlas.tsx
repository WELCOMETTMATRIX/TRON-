import { SceneHtml as Html } from "./Scene3DHtml";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { type MarketCoin } from "@/lib/market";
import type { CoinRead } from "@/lib/patterns";
import { ATLAS_LAYOUT, atlasPosition, stableOrder } from "@/lib/chart-layout";
import { validCandles, validPrices } from "@/lib/chart-safety";

/** Grow only the chart buffers; the scene and camera remain mounted. */
const CANDLES = 24;
const { columns: COLS, columnPitch: SX, bayPitch: SZ, width: W, height: H, frontZ, tiers } = ATLAS_LAYOUT;
export const DISTRICT_X = ATLAS_LAYOUT.districtX;

type Slot = { coin: MarketCoin; pos: [number, number, number] };

function candlesOf(c: MarketCoin) {
  const actual = validCandles(c.ohlc_7d);
  if (actual.length > 1) {
    const k = Math.max(1, Math.ceil(actual.length / CANDLES));
    const out: { o: number; h: number; l: number; c: number }[] = [];
    for (let i = 0; i < actual.length; i += k) {
      const g = actual.slice(i, i + k);
      const first = g[0], last = g.at(-1);
      if (first && last) out.push({ o: first.o, c: last.c, h: Math.max(...g.map((x) => x.h)), l: Math.min(...g.map((x) => x.l)) });
    }
    return out;
  }
  const s = validPrices(c.sparkline_in_7d?.price);
  // Only full history becomes a chart; panels without it keep their frame until history arrives.
  if (s.length < 2) return [];
  // Candles built from the real closing series: open = previous close, high/low = bucket extremes.
  const count = Math.min(CANDLES, s.length - 1);
  const k = s.length / count;
  return Array.from({ length: count }, (_, i) => {
    const g = s.slice(Math.floor(i * k), Math.max(Math.floor(i * k) + 1, Math.floor((i + 1) * k)));
    const o = (i === 0 ? g[0] : s[Math.floor(i * k) - 1]) ?? s[0] ?? 0;
    return { o, c: g.at(-1) ?? o, h: Math.max(o, ...g), l: Math.min(o, ...g) };
  });
}

export function TokenAtlas({ coins, onPick, showGreen = true, showRed = true, showRisk = true, reads }: {
  coins: MarketCoin[]; onPick?: (id: string) => void;
  showGreen?: boolean; showRed?: boolean; showRisk?: boolean; reads?: Map<string, CoinRead> | undefined;
}) {
  const capacity = Math.max(256, 2 ** Math.ceil(Math.log2(Math.max(1, coins.length))));
  const planes = useRef<THREE.InstancedMesh>(null);
  const bodies = useRef<THREE.InstancedMesh>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [nearby, setNearby] = useState<string[]>([]);
  const labelTimer = useRef(0);
  const visibility = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), point: new THREE.Vector3() }), []);

  // Each district has four readable tiers per bay, with a central aisle and space between bays.
  // Stable placement: a chart keeps its spot once shown; later discoveries append behind it
  // instead of re-sorting the gallery (which made every chart jump on each batch).
  const order = useRef(new Map<string, number>());
  const { slots, rowsG, rowsR } = useMemo(() => {
    const list = stableOrder(coins, order.current);
    const all: Slot[] = list.map((coin, index) => ({ coin, pos: atlasPosition(Math.floor(index / 2), index % 2 === 0 ? -1 : 1) }));
    return { slots: all, rowsG: Math.ceil(Math.ceil(list.length / 2) / (COLS * tiers)), rowsR: Math.ceil(Math.floor(list.length / 2) / (COLS * tiers)) };
  }, [coins]);

  const palette = useMemo(() => {
    const css = typeof document !== "undefined" ? getComputedStyle(document.documentElement) : null;
    return {
      up: new THREE.Color(css?.getPropertyValue("--scene-up").trim() || "#34d399"),
      down: new THREE.Color(css?.getPropertyValue("--scene-down").trim() || "#f05b5b"),
      risk: new THREE.Color(css?.getPropertyValue("--scene-risk").trim() || "#f59e0b"),
      panel: new THREE.Color(css?.getPropertyValue("--scene-panel").trim() || "#1a2230"),
      guide: new THREE.Color(css?.getPropertyValue("--scene-guide").trim() || "#637180"),
    };
  }, []);

  useFrame(({ camera }, delta) => {
    labelTimer.current += delta;
    if (labelTimer.current < 0.5) return;
    labelTimer.current = 0;
    visibility.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    visibility.frustum.setFromProjectionMatrix(visibility.matrix);
    const candidates = slots.flatMap((s) => {
      visibility.point.set(...s.pos);
      const distance = camera.position.distanceToSquared(visibility.point);
      return distance < 55 * 55 && visibility.frustum.containsPoint(visibility.point) ? [{ id: s.coin.id, distance }] : [];
    }).sort((a, b) => a.distance - b.distance).slice(0, 12).map((s) => s.id);
    setNearby((previous) => previous.join(",") === candidates.join(",") ? previous : candidates);
  });

  // Every panel gets a thin frame so charts stay visible while history is still loading.
  const frames = useMemo(() => {
    const v: number[] = [];
    const hw = (W + 0.3) / 2, hh = (H + 0.5) / 2;
    for (const { pos: [x, y, z] } of slots) {
      const a = [x - hw, y - hh, z], b = [x + hw, y - hh, z], c = [x + hw, y + hh, z], d = [x - hw, y + hh, z];
      v.push(...a, ...b, ...b, ...c, ...c, ...d, ...d, ...a);
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  }, [slots]);
  useEffect(() => () => frames.dispose(), [frames]);

  const wicks = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => wicks.dispose(), [wicks]);

  useLayoutEffect(() => {
    const p = planes.current, b = bodies.current;
    if (!p || !b) return;
    const d = new THREE.Object3D();
    const wv: number[] = [], wc: number[] = [];
    let n = 0;
    slots.forEach(({ coin, pos: [x, y, z] }, i) => {
      d.position.set(x, y, z); d.rotation.set(0, 0, 0); d.scale.set(W + 0.3, H + 0.5, 1); d.updateMatrix();
      p.setMatrixAt(i, d.matrix);
      const risky = showRisk && (reads?.get(coin.id)?.risk ?? 0) >= 65;
      p.setColorAt(i, risky ? palette.risk : palette.panel);
      const cs = candlesOf(coin);
      if (!cs.length) return;
      const lo = Math.min(...cs.map((k) => k.l)), span = Math.max(...cs.map((k) => k.h)) - lo || 1;
      const Y = (v: number) => y - H / 2 + ((v - lo) / span) * H;
      const step = W / cs.length;
      cs.forEach((k, j) => {
        if (n >= capacity * CANDLES) return;
        const cx = x - W / 2 + step * (j + 0.5);
        const col = k.c >= k.o ? palette.up : palette.down;
        d.position.set(cx, (Y(k.o) + Y(k.c)) / 2, z + 0.03);
        d.scale.set(step * 0.68, Math.max(0.02, Math.abs(Y(k.c) - Y(k.o))), 0.05); d.updateMatrix();
        b.setMatrixAt(n, d.matrix); b.setColorAt(n, col); n++;
        wv.push(cx, Y(k.l), z + 0.02, cx, Y(k.h), z + 0.02);
        wc.push(col.r, col.g, col.b, col.r, col.g, col.b);
      });
    });
    p.count = slots.length; b.count = n;
    p.instanceMatrix.needsUpdate = true; b.instanceMatrix.needsUpdate = true;
    if (p.instanceColor) p.instanceColor.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    p.computeBoundingSphere(); b.computeBoundingSphere();
    wicks.setAttribute("position", new THREE.Float32BufferAttribute(wv, 3));
    wicks.setAttribute("color", new THREE.Float32BufferAttribute(wc, 3));
    wicks.computeBoundingSphere();
  }, [slots, palette, wicks, showRisk, reads, capacity]);

  const slot = hovered == null ? undefined : slots[hovered];
  const read = slot ? reads?.get(slot.coin.id) : undefined;
  const guides = useMemo(() => {
    const vertices: number[] = [];
    const half = (COLS - 1) * SX / 2 + W / 2 + 1;
    for (const [cx, bays, enabled] of [[-DISTRICT_X, rowsG, showGreen], [DISTRICT_X, rowsR, showRed]] as const) {
      if (!enabled) continue;
      for (let bay = 0; bay < bays; bay++) {
        const z = frontZ - bay * SZ;
        for (let tier = 0; tier < tiers; tier++) {
          const y = ATLAS_LAYOUT.baseY + tier * ATLAS_LAYOUT.tierPitch - H / 2 - 0.35;
          vertices.push(cx - half, y, z, cx + half, y, z);
        }
        vertices.push(cx - half, 0.04, z + 3, cx + half, 0.04, z + 3);
      }
      const end = frontZ - Math.max(0, bays - 1) * SZ - 4;
      for (const x of [cx - half, cx + half]) vertices.push(x, 0.04, frontZ + 5, x, 0.04, end);
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  }, [rowsG, rowsR, showGreen, showRed]);
  useEffect(() => () => guides.dispose(), [guides]);

  return <group>
    <lineSegments geometry={guides} raycast={() => null}><lineBasicMaterial color={palette.guide} transparent opacity={0.28} depthWrite={false} /></lineSegments>
    <instancedMesh key={`planes-${capacity}`} ref={planes} args={[undefined, undefined, capacity]} frustumCulled={false}
      onClick={(e) => { e.stopPropagation(); const s = e.instanceId == null ? undefined : slots[e.instanceId]; if (s) onPick?.(s.coin.id); }}
      onPointerMove={(e) => { e.stopPropagation(); if (e.instanceId !== hovered) setHovered(e.instanceId ?? null); }}
      onPointerOut={() => setHovered(null)}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial transparent opacity={0.045} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
    <instancedMesh key={`bodies-${capacity}`} ref={bodies} args={[undefined, undefined, capacity * CANDLES]} frustumCulled={false} raycast={() => null}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
    <lineSegments geometry={frames} raycast={() => null} frustumCulled={false}><lineBasicMaterial color={palette.guide} transparent opacity={0.35} depthWrite={false} toneMapped={false} /></lineSegments>
    <lineSegments geometry={wicks} raycast={() => null} frustumCulled={false}><lineBasicMaterial vertexColors toneMapped={false} /></lineSegments>
    {slots.filter((s) => nearby.includes(s.coin.id) && s.coin.id !== slot?.coin.id).map((s) => <Html key={s.coin.id} position={[s.pos[0], s.pos[1] + H / 2 + 0.35, s.pos[2]]} center distanceFactor={25} zIndexRange={[15, 0]} className="pointer-events-none select-none">
      <div className="flex max-w-48 items-center gap-1.5 whitespace-nowrap font-mono text-[10px] text-muted-foreground">
        {s.coin.image && <img src={s.coin.image} alt="" className="h-3 w-3 rounded-full" />}<span className="truncate text-foreground">{s.coin.symbol.toUpperCase()}</span><span className={(s.coin.price_change_percentage_24h_in_currency ?? 0) >= 0 ? "text-up" : "text-down"}>{(s.coin.price_change_percentage_24h_in_currency ?? 0).toFixed(1)}%</span>
      </div>
    </Html>)}
    {slot && <mesh position={[slot.pos[0], slot.pos[1], slot.pos[2] - 0.01]}><planeGeometry args={[W + 0.5, H + 0.7]} /><meshBasicMaterial color={palette.up} transparent opacity={0.12} depthWrite={false} /></mesh>}
    {slot && <Html position={[slot.pos[0], slot.pos[1] + H / 2 + 0.9, slot.pos[2]]} center zIndexRange={[25, 0]} className="pointer-events-none whitespace-nowrap border border-border bg-card/95 p-2 font-mono text-xs">
      <div className="flex items-center gap-1.5 text-foreground">{slot.coin.image && <img src={slot.coin.image} alt="" className="h-4 w-4 rounded-full" />}{slot.coin.name} · {slot.coin.symbol.toUpperCase()} <span className="text-muted-foreground">#{slot.coin.market_cap_rank ?? "—"}</span></div>
      <div className="text-muted-foreground">${slot.coin.current_price.toLocaleString(undefined, { maximumFractionDigits: slot.coin.current_price < 1 ? 6 : 2 })} · <span className={(slot.coin.price_change_percentage_24h_in_currency ?? 0) >= 0 ? "text-up" : "text-down"}>{(slot.coin.price_change_percentage_24h_in_currency ?? 0).toFixed(2)}% 24h</span></div>
      <div className="text-muted-foreground">{slot.coin.ohlc_7d?.length ? "7D 4H OHLC candles" : slot.coin.sparkline_in_7d?.price.length ? "7D candles from hourly closes" : "Full history loading"}</div>
      {read && <div className={read.risk >= 65 ? "text-down" : "text-muted-foreground"}>AI risk {read.risk}/100{read.patterns.length ? ` · ${read.patterns.map((p) => p.name).join(", ")}` : ""}</div>}
      <div className="text-primary">Click to open</div>
    </Html>}
  </group>;
}

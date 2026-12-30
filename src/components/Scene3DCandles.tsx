import { useFrame } from "@react-three/fiber";
import { SceneHtml as Html } from "./Scene3DHtml";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { validCandles, validPrices } from "@/lib/chart-safety";

export type CandleChart = {
  id: string;
  symbol: string;
  name: string;
  image: string;
  price: number;
  change7d: number;
  marketCap: number;
  volume: number;
  series: number[]; // hourly 7d sparkline
  ohlc?: Candle[] | undefined; // real OHLC candles when available
};

export type Candle = { o: number; h: number; l: number; c: number };

/** Groups hourly closes into OHLC candles (default 6h buckets → ~28 candles for 7 days). */
export function toCandles(series: number[], bucket = 6): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < series.length; i += bucket) {
    const seg = series.slice(i, i + bucket + 1).filter((v) => Number.isFinite(v));
    if (seg.length < 2) continue;
    const first = seg[0], last = seg.at(-1);
    if (first == null || last == null) continue;
    out.push({ o: first, c: last, h: Math.max(...seg), l: Math.min(...seg) });
  }
  return out;
}

/** Simple moving average of candle closes; null until enough data. */
export function sma(candles: Candle[], n: number): (number | null)[] {
  return candles.map((_, i) => (i + 1 < n ? null : candles.slice(i + 1 - n, i + 1).reduce((a, k) => a + k.c, 0) / n));
}

/** Trend signal from fast/slow SMA and last close. */
export function signal(candles: Candle[]): "BULLISH" | "BEARISH" | "NEUTRAL" {
  const f = sma(candles, 5).at(-1), s = sma(candles, 12).at(-1), last = candles.at(-1)?.c;
  if (f == null || s == null || last == null) return "NEUTRAL";
  if (f > s && last > s) return "BULLISH";
  if (f < s && last < s) return "BEARISH";
  return "NEUTRAL";
}

const UP = new THREE.Color("#34d399");
const DOWN = new THREE.Color("#f05b5b");
const W = 7, H = 2.2;
const short = (v: number) => (v >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`);

export function CandlePanel({ chart, position, index, color = "#d4a64a", onPick, bare = false }: { chart: CandleChart; position: [number, number, number]; index: number; color?: string | undefined; onPick?: (() => void) | undefined; bare?: boolean }) {
  const candles = useMemo(() => {
    const actual = validCandles(chart.ohlc);
    const prices = validPrices(chart.series);
    return actual.length ? actual : toCandles(prices, prices.length <= 8 ? 1 : 6);
  }, [chart.ohlc, chart.series]);
  const bodies = useRef<THREE.InstancedMesh>(null);
  const wicks = useRef<THREE.InstancedMesh>(null);
  const grow = useRef<THREE.Group>(null);
  const grp = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const sig = useMemo(() => signal(candles), [candles]);

  const { maLine, closeLine, area, min, max } = useMemo(() => {
    const min = candles.length ? Math.min(...candles.map((k) => k.l)) : 0, max = candles.length ? Math.max(...candles.map((k) => k.h)) : 1;
    const y = (v: number) => ((v - min) / (max - min || 1)) * (H - 0.55) - H / 2 + 0.12;
    const step = (W - 0.3) / Math.max(candles.length, 1);
    const pts = sma(candles, 5).flatMap((v, i) => (v == null ? [] : [new THREE.Vector3(-W / 2 + 0.15 + step * (i + 0.5), y(v), 0.06)]));
    const cl = candles.map((k, i) => new THREE.Vector3(-W / 2 + 0.15 + step * (i + 0.5), y(k.c), 0.02));
    const pos: number[] = []; const idx: number[] = [];
    cl.forEach((p) => pos.push(p.x, p.y, 0, p.x, -H / 2, 0));
    for (let i = 0; i < cl.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const area = new THREE.BufferGeometry();
    area.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); area.setIndex(idx);
    return { maLine: new THREE.BufferGeometry().setFromPoints(pts), closeLine: new THREE.BufferGeometry().setFromPoints(cl), area, min, max };
  }, [candles]);

  useEffect(() => () => { maLine.dispose(); closeLine.dispose(); area.dispose(); }, [maLine, closeLine, area]);

  useLayoutEffect(() => {
    const b = bodies.current, w = wicks.current;
    if (!b || !w) return;
    b.count = w.count = candles.length;
    if (!candles.length) return;
    const m = new THREE.Matrix4();
    const y = (v: number) => ((v - min) / (max - min || 1)) * (H - 0.55) - H / 2 + 0.12;
    const step = (W - 0.3) / candles.length;
    candles.forEach((k, i) => {
      const x = -W / 2 + 0.15 + step * (i + 0.5);
      const top = y(Math.max(k.o, k.c)), bot = y(Math.min(k.o, k.c));
      const bh = Math.max(top - bot, 0.012);
      m.compose(new THREE.Vector3(x, (top + bot) / 2, 0.05), new THREE.Quaternion(), new THREE.Vector3(step * 0.62, bh, 0.06));
      b.setMatrixAt(i, m);
      const wh = Math.max(y(k.h) - y(k.l), 0.01);
      m.compose(new THREE.Vector3(x, (y(k.h) + y(k.l)) / 2, 0.05), new THREE.Quaternion(), new THREE.Vector3(0.012, wh, 0.012));
      w.setMatrixAt(i, m);
      const col = k.c >= k.o ? UP : DOWN;
      b.setColorAt(i, col);
      w.setColorAt(i, col);
    });
    b.count = w.count = candles.length;
    b.instanceMatrix.needsUpdate = w.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (w.instanceColor) w.instanceColor.needsUpdate = true;
    // History changes move the instances; stale bounds can cull an entire chart.
    b.computeBoundingSphere();
    w.computeBoundingSphere();
  }, [candles, min, max]);

  useFrame((s, d) => {
    const k = 1 - Math.exp(-6 * Math.min(d, 0.05));
    if (grow.current && s.clock.elapsedTime > index * 0.08) grow.current.scale.y += (1 - grow.current.scale.y) * k;
    if (grp.current) {
      if (bare) return;
      grp.current.position.y += (position[1] + (hover ? 0.2 : 0) - grp.current.position.y) * k;
      const sc = hover ? 1.06 : 1;
      grp.current.scale.setScalar(grp.current.scale.x + (sc - grp.current.scale.x) * k);
    }
  });

  const up = chart.change7d >= 0;
  const n = Math.max(candles.length, 1);
  return (
    <group ref={grp} position={position}>
      <mesh
        onClick={(e) => { e.stopPropagation(); onPick?.(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial color={color} transparent opacity={hover ? 0.06 : 0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {!candles.length && <Html center zIndexRange={[20, 0]} className="pointer-events-none whitespace-nowrap font-mono text-xs text-muted-foreground">{chart.symbol} · History unavailable</Html>}
      <group ref={grow} scale={[1, 0.01, 1]} position={[0, 0, 0]} visible={candles.length > 0}>
        <instancedMesh ref={bodies} args={[undefined, undefined, n]} visible={candles.length > 0}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial toneMapped={false} emissiveIntensity={0.5} metalness={0.2} roughness={0.4} />
        </instancedMesh>
        <instancedMesh ref={wicks} args={[undefined, undefined, n]} visible={candles.length > 0}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
        <mesh geometry={area}>
          <meshStandardMaterial color={color} transparent opacity={hover ? 0.22 : 0.1} side={THREE.DoubleSide} depthWrite={false} metalness={0.3} roughness={0.4} />
        </mesh>
        <line>
          <primitive object={closeLine} attach="geometry" />
          <lineBasicMaterial color={color} toneMapped={false} transparent opacity={0.9} />
        </line>
        <line>
          <primitive object={maLine} attach="geometry" />
          <lineBasicMaterial color="#ffffff" toneMapped={false} transparent opacity={0.35} />
        </line>
      </group>
      {!bare && <Html center distanceFactor={32} zIndexRange={[20, 0]} position={[0, H / 2 + 0.55, 0]} className="pointer-events-none select-none whitespace-nowrap font-mono text-[10px]">
        <span className="inline-flex items-center gap-1">
          {chart.image ? <img src={chart.image} alt="" className="h-3 w-3 rounded-full" /> : null}
          <span className="text-muted-foreground">{chart.symbol} {chart.ohlc?.length ? "4H OHLC" : "7D CLOSES"}</span>
          <span className={up ? "text-up" : "text-down"}>{up ? "+" : ""}{chart.change7d.toFixed(1)}%</span>
          {hover && <span className="text-foreground">${chart.price.toLocaleString(undefined, { maximumFractionDigits: chart.price < 2 ? 5 : 2 })} · MC {short(chart.marketCap)} · {sig}</span>}
        </span>
      </Html>}
    </group>
  );
}

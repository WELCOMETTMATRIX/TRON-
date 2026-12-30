import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { CandlePanel, sma, toCandles, type CandleChart } from '@/components/Scene3DCandles';
import { validCandles, validPrices } from '@/lib/chart-safety';
import { useScenePalette } from '@/components/Scene3DMaterials';
import { px, amt } from '@/lib/exchange/format';
import type { TimedCandle } from '@/lib/exchange/chart-data';
import { Label, Control } from './Space';

/** Price/time instruments around the preserved candlestick renderer. */
export function ProChart({ chart, timed = [], width = 9, height = 5, full = false, source = 'MARKET HISTORY', onPick }: {
  chart: CandleChart; timed?: TimedCandle[]; width?: number; height?: number; full?: boolean; source?: string; onPick?: () => void;
}) {
  const p = useScenePalette();
  const root = useRef<THREE.Group>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [count, setCount] = useState(84);
  const [moving, setMoving] = useState(true);
  const raw = useMemo(() => {
    const actual = validCandles(chart.ohlc);
    const prices = validPrices(chart.series);
    return timed.length ? timed : actual.length ? actual : toCandles(prices, prices.length <= 8 ? 1 : 6);
  }, [timed, chart.ohlc, chart.series]);
  const candles = raw.slice(-count);
  const times = timed.slice(-count);
  const current = candles[Math.min(hover ?? candles.length - 1, candles.length - 1)];
  const min = candles.length ? Math.min(...candles.map(c => c.l)) : 0;
  const max = candles.length ? Math.max(...candles.map(c => c.h)) : 1;
  const ma = sma(candles, 5).at(-1);
  const plotWidth = width - 1.55;
  const left = -width / 2;
  const plotX = left + plotWidth / 2;
  const y = (price: number) => ((price - min) / (max - min || 1) * 1.65 - 0.98) * height / 2.2;
  const x = (index: number) => left + plotWidth * (0.15 / 7 + (6.7 / 7) * (index + 0.5) / Math.max(1, candles.length));
  const maxVolume = Math.max(...times.map(c => c.volume), 1);
  const date = (time: number) => new Date(time).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  return <group ref={root}>
    {full && <>
      <Label position={[left, height / 2 + 1.55, 0.3]} align="left" size={0.14} width={width} color={p.metal}>{source}</Label>
      <Control label="−" position={[width / 2 - 2.6, height / 2 + 1.55, 0.3]} width={0.65} height={0.56} disabled={count >= 120} onClick={() => setCount(n => Math.min(120, n + 24))}/>
      <Control label="+" position={[width / 2 - 1.8, height / 2 + 1.55, 0.3]} width={0.65} height={0.56} disabled={count <= 24} onClick={() => setCount(n => Math.max(24, n - 24))}/>
      <Control label="MA 5" position={[width / 2 - 0.55, height / 2 + 1.55, 0.3]} width={1.55} height={0.56} active={moving} onClick={() => setMoving(!moving)}/>
      <Label position={[left, height / 2 + 0.9, 0.3]} align="left" size={0.14} width={width} color={current && current.c >= current.o ? p.up : p.down}>{current ? `O ${px(current.o)}  H ${px(current.h)}  L ${px(current.l)}  C ${px(current.c)}` : 'CANDLE HISTORY UNAVAILABLE'}</Label>
    </>}
    {[0, 0.25, 0.5, 0.75, 1].map(f => <group key={f}>
      <mesh position={[plotX, y(min + f * (max - min)), -0.06]}><planeGeometry args={[plotWidth, 0.012]}/><meshBasicMaterial color={p.seam} transparent opacity={0.6}/></mesh>
      <Label position={[width / 2, y(min + f * (max - min)), 0.24]} align="right" width={1.45} size={0.115} color={p.metal}>{px(min + f * (max - min))}</Label>
    </group>)}
    {[0.2, 0.4, 0.6, 0.8].map(f => <mesh key={f} position={[left + plotWidth * f, -height * 0.15, -0.06]}><planeGeometry args={[0.012, height * 0.75]}/><meshBasicMaterial color={p.seam} transparent opacity={0.35}/></mesh>)}
    <group position={[plotX, 0, 0.05]} scale={[plotWidth / 7, height / 2.2, 1]}>
      <CandlePanel bare chart={{ ...chart, ohlc: candles }} color={moving ? p.light : p.up} index={0} position={[0, 0, 0]} onPick={onPick}/>
    </group>
    <mesh position={[plotX, -height * 0.1, 0.25]}
      onClick={e => { e.stopPropagation(); onPick?.(); }}
      onPointerMove={e => { if (!root.current) return; const point = root.current.worldToLocal(e.point.clone()); setHover(Math.max(0, Math.min(candles.length - 1, Math.floor((point.x - left) / plotWidth * candles.length)))); }}
      onPointerOut={() => setHover(null)}>
      <planeGeometry args={[plotWidth, height]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/>
    </mesh>
    {hover !== null && current && <>
      <mesh position={[x(hover), -height * 0.15, 0.28]}><planeGeometry args={[0.014, height * 0.75]}/><meshBasicMaterial color={p.paper} transparent opacity={0.6}/></mesh>
      <mesh position={[plotX, y(current.c), 0.28]}><planeGeometry args={[plotWidth, 0.014]}/><meshBasicMaterial color={p.paper} transparent opacity={0.5}/></mesh>
    </>}
    {full && times.length > 0 && times.map((c, i) => {
      const barHeight = Math.max(0.015, c.volume / maxVolume * 0.5);
      return <mesh key={c.time} position={[x(i), -height / 2 - 0.55 + barHeight / 2, 0.1]}><boxGeometry args={[plotWidth / candles.length * 0.62, barHeight, 0.03]}/><meshBasicMaterial color={c.c >= c.o ? p.up : p.down} transparent opacity={0.45}/></mesh>;
    })}
    <Label position={[left, -height / 2 - (full ? 0.85 : 0.28), 0.3]} align="left" width={width * 0.52} size={0.12} color={p.metal}>{times[0] ? date(times[0].time) : 'HISTORY START'}</Label>
    <Label position={[width / 2, -height / 2 - (full ? 0.85 : 0.28), 0.3]} align="right" width={width * 0.46} size={0.12} color={p.metal}>{times.at(hover ?? -1) ? date(times.at(hover ?? -1)?.time ?? 0) : 'LATEST'}</Label>
    {full && <>
      <Label position={[left, -height / 2 - 1.5, 0.3]} align="left" width={width * 0.55} size={0.14} color={p.light}>{`SMA 5 ${ma ? px(ma) : '—'} / ${candles.length} CANDLES`}</Label>
      <Label position={[width / 2, -height / 2 - 1.5, 0.3]} align="right" width={width * 0.42} size={0.14} color={p.metal}>{times.length ? `VOL ${amt(times[Math.min(hover ?? times.length - 1, times.length - 1)]?.volume ?? 0)} ${chart.symbol.toUpperCase()}` : 'CLOSE-BASED HISTORY'}</Label>
    </>}
  </group>;
}
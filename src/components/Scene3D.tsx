import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { SceneHtml as Html } from "./Scene3DHtml";
import { DataMachine } from "./Scene3DMachine";
import { useScenePalette } from "./Scene3DMaterials";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { CandlePanel, type CandleChart } from "./Scene3DCandles";
import { TokenAtlas } from "./Scene3DAtlas";
import type { CoinRead } from "@/lib/patterns";
import type { MarketCoin } from "@/lib/market";
import { featuredPosition } from "@/lib/chart-layout";
import { FreeFlyControls } from "./Scene3DFlyControls";
import { SceneEnvironment } from "./Scene3DEnvironment";
import type { FlightInput } from "@/lib/flight-input";
import { useIsMobile } from "@/hooks/use-mobile";

export type Bar = { label: string; value: number; color: string; id?: string };
export type Pick = { kind: "network" | "coin" | "ribbon" | "category"; id: string };
export type Tile = { id: string; symbol: string; name?: string; image: string; price: number; change24h: number; marketCap: number; volume?: number; series: number[] };
export type Orb = { id: string; name: string; value: number; change: number };
const short = (v: number) => (v >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`);


function Tower({ bar, x, onPick }: { bar: Bar; x: number; maxLog: number; index: number; onPick?: () => void }) {
  return <DataMachine position={[x, 0, 0]} data={{ title: bar.label, value: short(bar.value), subtitle: "NETWORK / 24H", detail: "TRANSACTIONS PER DAY" }} onPick={onPick} />;
}

function Ribbon({ series, z, color, label, change, onPick }: { series: number[]; z: number; color: string; label: string; change: number; onPick?: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const min = Math.min(...series);
    const max = Math.max(...series);
    const pts = series.map((v, i) => new THREE.Vector3((i / (series.length - 1)) * 12 - 6, ((v - min) / (max - min || 1)) * 2.4 + 0.1, 0));
    const shape: number[] = [];
    const idx: number[] = [];
    pts.forEach((p) => shape.push(p.x, p.y, 0, p.x, 0, 0));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(shape, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const line = new THREE.BufferGeometry().setFromPoints(pts);
    return { g, line };
  }, [series]);
  useFrame((s, d) => {
    if (ref.current) ref.current.scale.y += (1 - ref.current.scale.y) * (1 - Math.exp(-2 * Math.min(d, 0.05)));
  });
  return (
    <group position={[0, 0, z]}>
      <mesh ref={ref} geometry={geo.g} scale={[1, 0.01, 1]} onClick={(e) => { e.stopPropagation(); onPick?.(); }} onPointerOver={() => { document.body.style.cursor = "pointer"; }} onPointerOut={() => { document.body.style.cursor = ""; }}>
        <meshStandardMaterial color={color} transparent opacity={0.18} side={THREE.DoubleSide} metalness={0.3} roughness={0.4} />
      </mesh>
      <line>
        <primitive object={geo.line} attach="geometry" />
        <lineBasicMaterial color={color} toneMapped={false} />
      </line>
      <Html zIndexRange={[20, 0]} position={[6.4, 1.2, 0]} className="pointer-events-none whitespace-nowrap font-mono text-[10px]">
        <span className="text-muted-foreground">{label}</span>{" "}
        <span className={change >= 0 ? "text-up" : "text-down"}>{change >= 0 ? "+" : ""}{change.toFixed(1)}%</span>
      </Html>
    </group>
  );
}

function CoinTile({ tile, position, onPick }: { tile: Tile; position: [number, number, number]; onPick?: () => void }) {
  const grp = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const up = tile.change24h >= 0;
  const color = up ? "#7fbf9a" : "#c96a6a";
  useFrame((s, d) => {
    if (!grp.current) return;
    const k = 1 - Math.exp(-8 * Math.min(d, 0.05));
    const target = hover ? 0.18 : 0;
    grp.current.position.y += (position[1] + target - grp.current.position.y) * k;
    const sc = hover ? 1.08 : 1;
    grp.current.scale.x += (sc - grp.current.scale.x) * k;
    grp.current.scale.y = grp.current.scale.z = grp.current.scale.x;
  });
  return (
    <group ref={grp} position={position}>
      <mesh
        onClick={(e) => { e.stopPropagation(); onPick?.(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <boxGeometry args={[1.7, 0.95, 0.04]} />
        <meshPhysicalMaterial color={hover ? "#26313d" : "#141c26"} emissive="#0e151d" emissiveIntensity={0.8} metalness={0.6} roughness={0.25} clearcoat={0.8} transparent opacity={hover ? 0.55 : 0.35} depthWrite={false} />
      </mesh>
      {tile.series.length > 12 && (
        <group position={[0, -0.12, 0.03]} scale={[0.22, 0.26, 0.22]}>
          <CandlePanel bare index={0} position={[0, 0, 0]} color={up ? "#34d399" : "#f05b5b"}
            chart={{ id: tile.id, symbol: tile.symbol, name: tile.name ?? tile.symbol, image: tile.image, price: tile.price, change7d: tile.change24h, marketCap: tile.marketCap, volume: tile.volume ?? 0, series: tile.series }} />
        </group>
      )}
      <Html zIndexRange={[20, 0]} position={[-0.8, 0.45, 0.03]} transform distanceFactor={2.6} className="pointer-events-none select-none">
        <div className="flex w-[150px] items-center gap-1.5 font-mono leading-tight">
          {tile.image ? <img src={tile.image} alt="" className="h-4 w-4 rounded-full" /> : null}
          <div className="min-w-0 flex-1">
            <div className="flex justify-between text-[9px] text-foreground"><span className="truncate">{tile.symbol} <span className="text-muted-foreground">{tile.name}</span></span><span className={up ? "text-up" : "text-down"}>{up ? "+" : ""}{tile.change24h.toFixed(2)}%</span></div>
            <div className="flex justify-between text-[8px] text-muted-foreground"><span>${tile.price.toLocaleString(undefined, { maximumFractionDigits: tile.price < 2 ? 4 : 2 })}</span><span>MC {short(tile.marketCap)}</span></div>
            {tile.volume ? <div className="text-right text-[7px] text-muted-foreground">VOL {short(tile.volume)}</div> : null}
          </div>
        </div>
      </Html>
    </group>
  );
}

function CategoryMachine({ orb, position, onPick }: { orb: Orb; position: [number, number, number]; onPick?: () => void }) {
  return <DataMachine position={position} data={{ title: orb.name, value: "$" + short(orb.value), subtitle: "SECTOR / MARKET CAP", detail: `${orb.change >= 0 ? "+" : ""}${orb.change.toFixed(2)}% / 24H`, positive: orb.change >= 0 }} onPick={onPick} />;
}

function Stage({ children, flightInput, chartCount = 0 }: { children: React.ReactNode; flightInput?: MutableRefObject<FlightInput> | undefined; chartCount?: number }) {
  const palette = useScenePalette();
  return (
    <>
      <color attach="background" args={[palette.room]} />
      <fog attach="fog" args={[palette.room, 220, 720]} />
      <ambientLight intensity={0.8} />
      <hemisphereLight args={[palette.paper, palette.floor, 1.4]} />
      <directionalLight position={[30, 60, 40]} intensity={2.2} color={palette.light} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-75} shadow-camera-right={75} shadow-camera-top={70} shadow-camera-bottom={-70} />
      <spotLight position={[0, 14, 6]} angle={0.5} penumbra={1} intensity={200} color={palette.paper} />
      <Environment resolution={256}>
        <Lightformer intensity={1.5} position={[0, 6, -4]} scale={[14, 2, 1]} />
        <Lightformer intensity={0.8} color={palette.copper} position={[-8, 2, 2]} rotation-y={Math.PI / 2} scale={[12, 1, 1]} />
        <Lightformer intensity={0.5} color={palette.light} position={[8, 2, 2]} rotation-y={-Math.PI / 2} scale={[12, 1, 1]} />
      </Environment>
      <SceneEnvironment chartCount={chartCount} />
      {children}
      <OrbitControls makeDefault enablePan screenSpacePanning minDistance={0.5} maxDistance={4000} minPolarAngle={0.01} maxPolarAngle={Math.PI - 0.01} rotateSpeed={0.9} zoomSpeed={2.2} panSpeed={1.6} zoomToCursor mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }} enableDamping dampingFactor={0.1} />
      <FreeFlyControls input={flightInput} />
    </>
  );
}

export default function Scene3D({
  bars = [],
  ribbons = [],
  tiles = [],
  orbs = [],
  candles = [],
  catalogue = [],
  reads,
  zones,
  onPick,
  flightInput,
}: {
  flightInput?: MutableRefObject<FlightInput>;
  candles?: CandleChart[];
  catalogue?: MarketCoin[];
  reads?: Map<string, CoinRead>;
  zones?: { green: boolean; red: boolean; risk: boolean };
  bars: Bar[];
  ribbons: { id?: string; label: string; series: number[]; color: string; change: number }[];
  tiles?: Tile[];
  orbs?: Orb[];
  onPick?: (p: Pick) => void;
}) {
  const isMobile = useIsMobile();
  const maxLog = Math.max(...bars.map((b) => Math.log10(b.value + 1)), 1);
  const COLS = 10;
  const spacing = 5.2;
  return (
    <Canvas shadows={!isMobile} dpr={isMobile ? 1 : [1, 1.5]} camera={{ position: candles.length === 1 && !catalogue.length ? [0, 6, 15] : [0, 16, 52], fov: 50, far: 1200 }} gl={{ antialias: true }} fallback={<div className="grid h-full place-items-center p-6 text-muted-foreground">3D is unavailable on this device. Market data remains available below.</div>}>
      <Stage flightInput={flightInput} chartCount={catalogue.length}>
        <TokenAtlas coins={catalogue} reads={reads} showGreen={zones?.green ?? true} showRed={zones?.red ?? true} showRisk={zones?.risk ?? true} onPick={(id) => onPick?.({ kind: "coin", id })} />
        <group position={[0, 0, -10]}>
          {bars.map((b, i) => (
            <Tower key={b.label} bar={b} index={i} maxLog={maxLog} x={(i - (bars.length - 1) / 2) * spacing} onPick={() => onPick?.({ kind: "network", id: b.id ?? b.label })} />
          ))}
        </group>
        <group position={[0, 0, 0]}>
          {(candles.length ? candles : []).map((c, i) => {
            const PAL = ["#d4a64a", "#8fb3c9", "#b9c2cc", "#7fbf9a", "#c98f6a", "#a99ccf"];
            return <CandlePanel key={c.id} chart={c} index={i} color={PAL[i % PAL.length]} position={candles.length === 1 ? [0, 4, 5] : featuredPosition(i)} onPick={() => onPick?.({ kind: "coin", id: c.id })} />;
          })}
          {!candles.length && ribbons.map((r, i) => (
            <Ribbon key={r.label} {...r} z={-i * 1.1} onPick={() => onPick?.({ kind: "ribbon", id: r.id ?? r.label })} />
          ))}
        </group>
        <group position={[0, 0, 5]}>
          {tiles.map((t, i) => {
            const row = Math.floor(i / COLS), col = i % COLS;
            const x = (col - (COLS - 1) / 2) * 1.85;
            return <CoinTile key={t.id} tile={t} position={[x, 0.55 + row * 0.35, 6 - row * 1.4]} onPick={() => onPick?.({ kind: "coin", id: t.id })} />;
          })}
        </group>
        <group>
          {orbs.map((o, i) => <CategoryMachine key={o.id} orb={o} position={[(i % 2 ? 1 : -1) * (28 + Math.floor(i / 2) % 3 * 5.2), 0, 3 - Math.floor(i / 6) * 8]} onPick={() => onPick?.({ kind: "category", id: o.id })} />)}
        </group>
      </Stage>
    </Canvas>
  );
}

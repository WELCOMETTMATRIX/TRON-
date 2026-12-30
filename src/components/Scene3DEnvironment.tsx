import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ATLAS_LAYOUT } from '@/lib/chart-layout';
import { useScenePalette } from './Scene3DMaterials';

type Part = { pos: [number, number, number]; scale: [number, number, number] };
function Assembly({ parts, color, emissive = false }: { parts: Part[]; color: string; emissive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!ref.current) return;
    const d = new THREE.Object3D();
    parts.forEach((p,i) => { d.position.set(...p.pos); d.scale.set(...p.scale); d.updateMatrix(); ref.current?.setMatrixAt(i,d.matrix); });
    ref.current.instanceMatrix.needsUpdate = true; ref.current.computeBoundingSphere();
  }, [parts]);
  return <instancedMesh key={parts.length} ref={ref} args={[undefined,undefined,parts.length]} raycast={() => null} receiveShadow={!emissive}>
    <boxGeometry args={[1,1,1]} />
    {emissive ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} metalness={.45} roughness={.48} />}
  </instancedMesh>;
}

/** Bays needed so every chart (40 per side per bay) stands on lit floor. */
export function baysFor(chartCount: number) {
  const perBay = ATLAS_LAYOUT.columns * ATLAS_LAYOUT.tiers * 2;
  // Grow in 25-bay steps so streaming discoveries don't rebuild the room every batch.
  return Math.max(26, Math.ceil((Math.ceil(chartCount / perBay) + 3) / 25) * 25);
}

// Deterministic hash noise keeps the texture identical across reloads.
const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

function Floor({ length }: { length: number }) {
  const p = useScenePalette();
  const [maps,setMaps] = useState<{ color: THREE.CanvasTexture; rough: THREE.CanvasTexture } | null>(null);
  useEffect(() => {
    const S = 512;
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); if (!g) return;
    g.fillStyle=p.floor; g.fillRect(0,0,S,S);
    // Four machined sub-panels per tile with slight per-panel tone shifts.
    for (const [ox,oy] of [[0,0],[256,0],[0,256],[256,256]] as const) {
      g.fillStyle=p.inset; g.globalAlpha=.82 + hash(ox,oy)*.18; g.fillRect(ox+8,oy+8,240,240);
      g.globalAlpha=1; g.strokeStyle=p.metal; g.lineWidth=1.5; g.strokeRect(ox+11,oy+11,234,234);
      for(const x of [ox+22,ox+234]) for(const y of [oy+22,oy+234]) { g.fillStyle=p.seam; g.beginPath(); g.arc(x,y,3.5,0,Math.PI*2); g.fill(); g.strokeStyle=p.metal; g.lineWidth=.8; g.stroke(); }
    }
    // Brushed grain and soft wear speckle.
    for(let i=0;i<2400;i++) { const x=hash(i,1)*S, y=hash(i,2)*S; g.globalAlpha=.05+hash(i,3)*.08; g.fillStyle=hash(i,4)>.5?p.paper:p.seam; g.fillRect(x,y,2+hash(i,5)*22,1); }
    g.globalAlpha=1; g.strokeStyle=p.seam; g.lineWidth=6; g.strokeRect(0,0,S,S);
    const color=new THREE.CanvasTexture(c); color.colorSpace=THREE.SRGBColorSpace; color.wrapS=color.wrapT=THREE.RepeatWrapping; color.anisotropy=8;
    // Roughness map: seams and bolts read matte, panel faces slightly polished.
    const r=document.createElement('canvas'); r.width=r.height=S; const rg=r.getContext('2d');
    if(rg){ rg.filter='grayscale(1) contrast(1.4)'; rg.drawImage(c,0,0); }
    const rough=new THREE.CanvasTexture(r); rough.colorSpace=THREE.NoColorSpace; rough.wrapS=rough.wrapT=THREE.RepeatWrapping; rough.repeat.copy(color.repeat);
    setMaps({color,rough}); return()=>{ color.dispose(); rough.dispose(); };
  },[p]);
  // Constant 4-unit tiles whatever the floor length.
  useEffect(() => { if (!maps) return; for (const t of [maps.color, maps.rough]) { t.repeat.set(40, length/4); t.needsUpdate = true; } }, [maps, length]);
  return <mesh rotation-x={-Math.PI/2} position={[0,-.02,40-length/2]} receiveShadow raycast={() => null}>
    <planeGeometry args={[160,length]} />
    <meshStandardMaterial key={maps ? 'textured' : 'pending'} map={maps?.color ?? null} roughnessMap={maps?.rough ?? null} bumpMap={maps?.rough ?? null} bumpScale={.03} color={maps ? p.paper : p.floor} metalness={.38} roughness={.62} envMapIntensity={.6} />
  </mesh>;
}

/** Open architectural galleries: no roof or walls blocking free-flight or chart faces. */
export function SceneEnvironment({ chartCount = 0 }: { chartCount?: number }) {
  const p=useScenePalette();
  const pulse=useRef<THREE.InstancedMesh>(null);
  const elapsed=useRef(0);
  const reduced=useRef(false);
  useEffect(()=>{reduced.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;},[]);
  const bays=baysFor(chartCount);
  const depth=-ATLAS_LAYOUT.frontZ + bays*ATLAS_LAYOUT.bayPitch;
  const floorLength=Math.ceil((depth+60)/20)*20;
  const {structural,trim,lights,copper}=useMemo(()=>{
    const structural:Part[]=[],trim:Part[]=[],lights:Part[]=[],copper:Part[]=[];
    const add=(arr:Part[],pos:Part['pos'],scale:Part['scale'])=>arr.push({pos,scale});
    for(let bay=0;bay<bays;bay++) {
      const z=ATLAS_LAYOUT.frontZ-bay*ATLAS_LAYOUT.bayPitch;
      for(const s of [-1,1]) {
        add(structural,[s*70,8,z],[.8,16,1.2]);
        add(trim,[s*69.5,8,z],[.1,15,.25]);
        add(lights,[s*69.4,8,z],[.07,12,.1]);
        add(structural,[s*37,16,z],[66,.45,.8]);
        add(lights,[s*37,15.73,z],[60,.06,.28]);
        add(structural,[s*6,.14,z],[1.2,.28,5]);
        add(lights,[s*5.4,.3,z],[.08,.05,4]);
        add(copper,[s*67,14,z-9],[.14,.14,18]);
        // Bay number plinth every fifth bay helps orientation in long galleries.
        if(bay%5===0) add(trim,[s*8.2,.4,z],[.6,.8,.6]);
      }
    }
    for(const s of [-1,1]) {
      add(structural,[s*32,.16,-8],[57,.32,30]);
      add(trim,[s*32,.33,7],[57,.045,.15]);
      add(lights,[s*5,.035,40-floorLength/2],[.08,.06,floorLength-20]);
      add(structural,[s*68,5,16],[1.1,10,1.5]);
      add(lights,[s*67.4,5,16],[.06,8,.3]);
      // Side curbs frame the deck edges.
      add(trim,[s*80,.12,40-floorLength/2],[.4,.24,floorLength]);
    }
    add(structural,[0,20,16],[137,.65,1.5]);
    // Ceiling light rails run the full gallery length for depth and orientation.
    for(const x of [-52,-20,20,52]) { add(structural,[x,22,40-floorLength/2],[.5,.3,floorLength-40]); add(lights,[x,21.82,40-floorLength/2],[.18,.04,floorLength-44]); }
    add(lights,[0,19.65,16],[125,.05,.4]);
    return {structural,trim,lights,copper};
  },[bays,floorLength]);
  useFrame((_,delta)=>{
    if(!pulse.current || reduced.current)return;
    elapsed.current+=Math.min(delta,.05); const d=new THREE.Object3D();
    for(let i=0;i<16;i++){d.position.set(i%2 ? 5 : -5,.075,30-((elapsed.current*7+Math.floor(i/2)*56)%depth));d.scale.set(.12,.045,1.4);d.updateMatrix();pulse.current.setMatrixAt(i,d.matrix);}
    pulse.current.instanceMatrix.needsUpdate=true;
  });
  return <>
    <Floor length={floorLength} />
    {/* Horizon glow closes the vista without walls blocking flight. */}
    <mesh position={[0,30,40-floorLength-20]} raycast={()=>null}><planeGeometry args={[420,90]} /><meshBasicMaterial color={p.light} transparent opacity={.07} toneMapped={false} depthWrite={false} /></mesh>
    <mesh position={[0,6,40-floorLength-19]} raycast={()=>null}><planeGeometry args={[420,14]} /><meshBasicMaterial color={p.copper} transparent opacity={.08} toneMapped={false} depthWrite={false} /></mesh>
    <Assembly parts={structural} color={p.shell} />
    <Assembly parts={trim} color={p.metal} />
    <Assembly parts={lights} color={p.light} emissive />
    <Assembly parts={copper} color={p.copper} />
    <instancedMesh ref={pulse} args={[undefined,undefined,16]} frustumCulled={false} raycast={()=>null}><boxGeometry args={[1,1,1]} /><meshBasicMaterial color={p.up} toneMapped={false} /></instancedMesh>
  </>;
}

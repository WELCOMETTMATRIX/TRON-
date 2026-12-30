import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Text3D, RoundedBox } from '@react-three/drei';
import { SceneHtml as Html } from '@/components/Scene3DHtml';
import { Suspense, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import * as THREE from 'three';
import { Button } from '@/components/ui/button';
import { useScenePalette } from '@/components/Scene3DMaterials';
import { Chamber } from './Chamber';

export type Point = [number, number, number];
export function useCompact() { return useThree(s => s.size.width / s.size.height < 0.85); }
export function Label({ children, position = [0,0,0], size = 0.22, color, width = 10, align = 'center' }: { children: string; position?: Point; size?: number; color?: string; width?: number; align?: 'left' | 'center' | 'right' }) {
  const p = useScenePalette();
  const compact = useCompact();
  const readableSize = Math.max(compact ? 0.21 : 0.13, size * (compact ? 1.65 : 1.25));
  const id = useId();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const store = window.__tron ?? { controls: {}, labels: {} }; window.__tron = store;
    store.labels[id] = children;
    return () => { if (window.__tron) delete window.__tron.labels[id]; };
  }, [id, children]);
  const data = useMemo(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const fontSize = 64;
    ctx.font = `500 ${fontSize}px "DM Sans", sans-serif`;
    canvas.width = Math.max(8, Math.ceil(ctx.measureText(children).width + 8)); canvas.height = 88;
    ctx.font = `500 ${fontSize}px "DM Sans", sans-serif`;
    ctx.fillStyle = color ?? p.paper; ctx.textBaseline = 'middle'; ctx.fillText(children, 4, 44);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter;
    const naturalWidth=canvas.width / 64 * readableSize;
    const scale=Math.min(1,width/naturalWidth);
    return { texture, w:naturalWidth*scale, h: readableSize * 88 / 64*scale };
  }, [children, readableSize, color, p.paper, width]);
  useEffect(() => () => data?.texture.dispose(), [data]);
  if (!data) return null;
  return <mesh position={[position[0] + (align === 'left' ? data.w / 2 : align === 'right' ? -data.w / 2 : 0),position[1],position[2]]}>
    <planeGeometry args={[data.w,data.h]} /><meshBasicMaterial map={data.texture} transparent depthWrite={false} toneMapped={false} />
  </mesh>;
}

declare global { interface Window { __tron?: { controls: Record<string,{x:number;y:number;disabled:boolean}>; labels: Record<string,string> } } }
export function Control({ label, position, onClick, active = false, disabled = false, color, radius = 0.3, width, textSize = 0.16, height }: { label: string; position: Point; onClick: () => void; active?: boolean; disabled?: boolean; color?: string; radius?: number; width?: number; textSize?: number; height?: number | undefined }) {
  const p = useScenePalette(); const group = useRef<THREE.Group>(null); const anim = useRef<THREE.Group>(null);
  const [hover,setHover] = useState(false); const [pressed,setPressed] = useState(false); const compact=useCompact();
  const point = useMemo(() => new THREE.Vector3(),[]);
  const btnWidth = width ?? radius * 2;
  const controlHeight = height ?? Math.min(0.92, Math.max(compact ? 0.62 : 0.56, btnWidth * (compact ? 0.38 : 0.42)));
  useFrame(({camera,size}, delta) => {
    if (anim.current) {
      const k = 1 - Math.exp(-14 * Math.min(delta, 0.05));
      const tz = disabled ? 0 : pressed ? -0.04 : hover ? 0.1 : active ? 0.04 : 0;
      const ts = disabled ? 1 : pressed ? 0.98 : hover ? 1.01 : 1;
      anim.current.position.z += (tz - anim.current.position.z) * k;
      anim.current.scale.x += (ts - anim.current.scale.x) * k;
      anim.current.scale.y += (ts - anim.current.scale.y) * k;
    }
    if (import.meta.env.DEV && group.current) {
      const store = window.__tron ?? { controls: {}, labels: {} }; window.__tron = store;
      group.current.getWorldPosition(point); point.project(camera);
      store.controls[label] = { x:(point.x+1)*size.width/2, y:(1-point.y)*size.height/2, disabled };
    }
  });
  useEffect(() => () => { if (window.__tron) delete window.__tron.controls[label]; },[label]);
  const c = disabled ? p.seam : color ?? p.light;
  return <group ref={group} position={position} onClick={e => {e.stopPropagation(); if(!disabled) onClick();}}
      onPointerDown={e=>{e.stopPropagation();if(!disabled)setPressed(true);}}
      onPointerUp={()=>{setPressed(false);}}
      onPointerOver={e=>{e.stopPropagation();setHover(true);document.body.style.cursor=disabled?'not-allowed':'pointer';}}
      onPointerOut={()=>{setHover(false);setPressed(false);document.body.style.cursor='';}}>
    <group ref={anim}>
      <RoundedBox args={[btnWidth,controlHeight,0.16]} radius={Math.min(0.09,controlHeight*0.24,btnWidth*0.24)} smoothness={4}>
        <meshPhysicalMaterial color={active?c:hover?p.shell:p.screen} roughness={0.4} clearcoat={1} clearcoatRoughness={0.22} metalness={0.18} emissive={c} emissiveIntensity={active?0.08:hover?0.04:0.005} transparent opacity={disabled?0.5:1} />
      </RoundedBox>
      <mesh position={[0,controlHeight/2-0.025,0.088]}><planeGeometry args={[Math.max(0.1,btnWidth-0.22),0.014]}/><meshBasicMaterial color={p.paper} transparent opacity={disabled?0.08:active?0.75:hover?0.55:0.25} toneMapped={false}/></mesh>
      <mesh position={[0,-controlHeight/2+0.035,0.092]}><planeGeometry args={[Math.max(0.1,btnWidth*0.8),0.022]}/><meshBasicMaterial color={active?c:hover?c:p.metal} transparent opacity={disabled?0.12:active?1:hover?0.75:0.32} toneMapped={false}/></mesh>
      <Label position={[0,0,0.1]} size={textSize} width={btnWidth*0.84} color={active?p.screen:disabled?p.metal:p.paper}>{label}</Label>
      <Html><Button className="sr-only" aria-label={label} disabled={disabled} onClick={onClick}>{label}</Button></Html>
    </group>
  </group>;
}

/** iOS-style frosted glass slab: physical transmission with roughness samples a blurred copy of the scene behind. */
export function GlassPanel({ size, position = [0,0,0], radius = 0.28, tint, depth = 0.08, children, onClick }: { size:[number,number]; position?:Point; radius?:number; tint?:string; depth?:number; children?:ReactNode; onClick?:()=>void }) {
  const p = useScenePalette(); const [hover,setHover]=useState(false); const group=useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!group.current || !onClick) return;
    const k = 1 - Math.exp(-10 * Math.min(delta, 0.05));
    const tz = hover ? 0.08 : 0;
    const ts = hover ? 1.012 : 1;
    group.current.position.z += (position[2] + tz - group.current.position.z) * k;
    group.current.scale.x += (ts - group.current.scale.x) * k;
    group.current.scale.y += (ts - group.current.scale.y) * k;
  });
  return <group ref={group} position={position}>
    <RoundedBox args={[size[0],size[1],depth]} radius={Math.min(radius,depth/2,size[0]/2,size[1]/2)} smoothness={5} position={[0,0,-depth/2-0.02]}
      onClick={e=>{if(!onClick)return;e.stopPropagation();onClick();}}
      onPointerOver={e=>{if(!onClick)return;e.stopPropagation();setHover(true);document.body.style.cursor='pointer';}}
      onPointerOut={()=>{if(!onClick)return;setHover(false);document.body.style.cursor='';}}>
      <meshPhysicalMaterial color={tint??p.screen} roughness={0.28} metalness={0.38} clearcoat={1} clearcoatRoughness={0.16} envMapIntensity={0.85} emissive={p.light} emissiveIntensity={hover?0.06:0.012}/>
    </RoundedBox>
    {/* Hairline highlight along the top edge, like iOS glass rims. */}
    <mesh position={[0,size[1]/2-0.02,0.005]}><planeGeometry args={[size[0]-radius*2,0.012]}/><meshBasicMaterial color={p.paper} transparent opacity={0.5} toneMapped={false}/></mesh>
    {children}
  </group>;
}

/** Circular token logo textured from the market feed, with a monogram fallback when the image is unavailable. */
const logoCache=new Map<string,Promise<THREE.Texture|null>>();
function loadLogo(url:string){ let pr=logoCache.get(url); if(!pr){ pr=new Promise(res=>{ const l=new THREE.TextureLoader(); l.setCrossOrigin('anonymous'); l.load(url,t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;res(t);},undefined,()=>res(null)); }); logoCache.set(url,pr);} return pr; }
export function TokenLogo({ url, symbol, size = 0.5, position = [0,0,0] }: { url?:string; symbol:string; size?:number; position?:Point }) {
  const p=useScenePalette(); const [tex,setTex]=useState<THREE.Texture|null>(null);
  useEffect(()=>{ let on=true; setTex(null); const candidates=[url,`https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${symbol.toLowerCase()}.png`].filter((v):v is string=>!!v); void (async()=>{for(const candidate of candidates){const t=await loadLogo(candidate);if(!on)return;if(t){setTex(t);return;}}})(); return()=>{on=false;}; },[url,symbol]);
  return <group position={position}>
    <mesh position={[0,0,-0.01]}><circleGeometry args={[size/2+0.04,48]}/><meshStandardMaterial color={p.paper} metalness={0.2} roughness={0.25}/></mesh>
    {tex?<mesh><circleGeometry args={[size/2,48]}/><meshBasicMaterial map={tex} transparent toneMapped={false}/></mesh>
      :<><mesh><circleGeometry args={[size/2,48]}/><meshBasicMaterial color={p.shell}/></mesh><Label position={[0,0,0.01]} size={size*0.32} width={size}>{symbol.slice(0,3).toUpperCase()}</Label></>}
  </group>;
}

export function Keyboard({ onKey, position = [0,0,0], numeric = false }: { onKey:(key:string)=>void; position?:Point; numeric?:boolean }) {
  const compact=useCompact();
  const rows = numeric ? ['123','456','789','.0⌫'] : ['1234567890','qwertyuiop','asdfghjkl','zxcvbnm@.','-_+⌫'];
  const step = numeric ? (compact?0.74:0.7) : (compact?0.58:0.56);
  const rowStep = numeric ? 0.82 : (compact?0.6:0.57);
  return <group position={position}>{rows.map((row,r)=>[...row].map((key,c)=><Control key={`${r}-${c}`} label={key} position={[(c-(row.length-1)/2)*step,-r*rowStep,0]} radius={numeric?(compact?0.32:0.28):0.24} height={compact?(numeric?0.62:0.56):undefined} textSize={0.2} onClick={()=>onKey(key)}/>))}</group>;
}
export function editText(value:string,key:string) { return key==='⌫'?value.slice(0,-1):value+key; }

function Room({children}: {children:ReactNode}) {
  const p=useScenePalette(); const compact=useCompact(); const {camera,size}=useThree(); const nav=useNavigate();
  const path=useRouterState({select:s=>s.location.pathname});
  useEffect(()=>{
    const aspect=size.width/size.height; const width=compact?10.8:21;
    const height=compact?width/aspect:16.4;
    const distance=Math.max(height/2/Math.tan(25*Math.PI/180),width/2/Math.tan(25*Math.PI/180)/aspect);
    camera.position.set(0,0,distance); camera.lookAt(0,0,0); camera.updateProjectionMatrix();
  },[camera,size,compact]);
  const ready=useRef(false);
  useFrame(()=>{if(!ready.current){document.querySelector('[data-tron-space]')?.setAttribute('data-scene-ready','1');ready.current=true;}});
  const top=compact?10.2:6.9;
  return <>
    <color attach="background" args={[p.room]}/><fog attach="fog" args={[p.room,45,100]}/>
    <ambientLight intensity={0.55}/><hemisphereLight args={[p.paper,p.floor,1.1]}/>
    <directionalLight position={[4,12,12]} intensity={1.8} color={p.paper}/>
    <Environment resolution={256}>
      <Lightformer form="rect" position={[0,9,6]} scale={[22,5,1]} intensity={3}/>
      <Lightformer form="rect" position={[-12,2,4]} rotation-y={Math.PI/2} scale={[16,3,1]} color={p.light} intensity={1.6}/>
      <Lightformer form="rect" position={[12,2,4]} rotation-y={-Math.PI/2} scale={[16,3,1]} color={p.copper} intensity={1.1}/>
    </Environment>
    <Chamber compact={compact}/>
    <Suspense fallback={<Label position={[compact?-4.85:-9.1,top,0]} size={0.53} align="left" color={p.light}>TRON</Label>}>
      <Text3D font="/fonts/tron.typeface.json" position={[compact?-4.85:-9.1,top-0.25,0]} size={compact?0.62:0.58} height={0.15} bevelEnabled bevelSize={0.012} bevelThickness={0.012} letterSpacing={0}>
        TRON<meshStandardMaterial color={p.light} metalness={0.65} roughness={0.25}/>
      </Text3D>
    </Suspense>
    {compact?<Label position={[4.75,top,0]} width={4.2} size={0.14} align="right" color={p.up}>PAPER TRADING LIVE</Label>:<Label position={[-6.5,top-0.05,0]} width={5.5} size={0.13} align="left" color={p.metal}>SPOT / PAPER TERMINAL</Label>}
    {(['Markets','Trade','Atlas','Assets'] as const).map((name,i)=><Control key={name} label={name} position={[compact?(i-1.5)*2.48:2.8+i*1.85,compact?top-1.28:top-0.1,0]} width={compact?2.24:1.62} height={compact?0.74:0.68} textSize={compact?0.19:0.17} active={name==='Markets'?path==='/':name==='Trade'?path.startsWith('/trade'):name==='Atlas'?path==='/atlas':path==='/portfolio'} onClick={()=>{
      if(name==='Markets') void nav({to:'/'}); else if(name==='Atlas') void nav({to:'/atlas'}); else if(name==='Assets') void nav({to:'/portfolio'}); else void nav({to:'/trade/$id',params:{id:localStorage.getItem('vx:last-trade')??'bitcoin'}});
    }}/>) }
    <mesh position={[0,compact?top-2.05:top-0.82,-0.2]}><planeGeometry args={[compact?10:19.5,0.02]}/><meshBasicMaterial color={p.metal} transparent opacity={0.4}/></mesh>
    {children}
    <Label position={[0,compact?-10.75:-7.2,0]} size={0.12} width={compact?10:18} color={p.metal}>NO LOGIN REQUIRED / PRACTICE USDT / LIVE VENUES / FEE 0.1%</Label>
    <Parallax compact={compact}/>
  </>;
}
function Parallax({compact}:{compact:boolean}) {
  const reduced=useRef(false);
  useEffect(()=>{reduced.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;},[]);
  useFrame(({camera,pointer},delta)=>{
    if(compact||reduced.current)return;
    const k=1-Math.exp(-4*Math.min(delta,0.05));
    camera.position.x+=(pointer.x*0.5-camera.position.x)*k;
    camera.position.y+=(pointer.y*0.3-camera.position.y)*k;
    camera.lookAt(0,0,0);
  });return null;
}
export function Space({children}: {children:ReactNode}) {
  return <main data-tron-space className="tron-space"><div className="tron-viewport"><Canvas dpr={[1,1.75]} camera={{fov:50,near:0.1,far:180}} gl={{antialias:true,toneMapping:THREE.ACESFilmicToneMapping,toneMappingExposure:1}}><Room>{children}</Room></Canvas></div></main>;
}

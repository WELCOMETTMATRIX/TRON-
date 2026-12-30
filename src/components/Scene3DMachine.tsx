import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useScenePalette } from './Scene3DMaterials';

export type MachineReadout = { title: string; value: string; subtitle: string; detail: string; positive?: boolean };

/** Purpose-built Vytron cabinets, inspired by the user's layered arcade reference. */
export function DataMachine({ data, position, onPick }: { data: MachineReadout; position: [number, number, number]; onPick?: (() => void) | undefined }) {
  const palette = useScenePalette();
  const [hovered, setHovered] = useState(false);
  const scan = useRef<THREE.Mesh>(null);
  const elapsed = useRef(0);
  const reduced = useRef(false);
  const accent = data.positive === undefined ? palette.light : data.positive ? palette.up : palette.down;
  const shell = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) => {
      const g = new THREE.BoxGeometry(w, h, d); g.rotateX(tilt); g.translate(x, y, z); parts.push(g);
    };
    box(4.4, .28, 2.8, 0, .14, 0); // anchored base
    box(3.5, 2, 2, 0, 1.2, -.15); // equipment pedestal
    box(4.1, .4, 2.6, 0, 2.4, .1, -.12); // sloped control deck
    box(.26, 2.6, 1.1, -2, 3.8, -.25); box(.26, 2.6, 1.1, 2, 3.8, -.25);
    box(4.2, .32, 1.1, 0, 5.15, -.25); box(4.2, .28, 1.1, 0, 2.7, -.25);
    box(3.8, 2.4, .25, 0, 3.9, -.7); // recessed rear screen housing
    for (let i = 0; i < 7; i++) box(2.6, .035, .08, 0, .65 + i * .14, .9); // intake slats
    box(.7, .5, .06, 1.1, 1.75, .9); // service plate
    const result = mergeGeometries(parts); parts.forEach(p => p.dispose()); return result;
  }, []);
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
    const g = c.getContext('2d'); if (!g) return;
    g.fillStyle = palette.screen; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = palette.shell; g.lineWidth = 1;
    for (let y = 0; y < 640; y += 32) { g.beginPath(); g.moveTo(0,y); g.lineTo(1024,y); g.stroke(); }
    g.fillStyle = accent; g.fillRect(40, 44, 8, 48);
    g.font = '500 26px monospace'; g.fillText('VYTRON / ' + data.subtitle.toUpperCase(), 70, 78);
    g.fillStyle = palette.paper;
    const title = data.title.toUpperCase(); let font = 45;
    while (font > 23) { g.font = `600 ${font}px monospace`; if (g.measureText(title).width <= 930) break; font--; }
    g.fillText(title, 42, 158);
    g.font = '600 96px monospace'; g.fillText(data.value, 42, 315);
    g.fillStyle = accent; g.font = '500 32px monospace'; g.fillText(data.detail, 42, 390);
    g.strokeStyle = palette.metal; g.beginPath(); g.moveTo(42,445); g.lineTo(980,445); g.stroke();
    g.fillStyle = palette.paper; g.font = '24px monospace'; g.fillText('MARKET TELEMETRY',42,510);
    g.fillStyle = palette.metal; g.fillText('VY / READOUT',42,562);
    // Graphic grille, not simulated readings or fabricated history.
    for (let i = 0; i < 30; i++) { g.fillStyle = i % 5 === 0 ? accent : palette.shell; g.fillRect(640+i*11,490,5,65); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    setTexture(t); return () => t.dispose();
  }, [data.title, data.value, data.subtitle, data.detail, palette, accent]);
  useEffect(() => () => shell?.dispose(), [shell]);
  useFrame((_, delta) => {
    if (!scan.current || reduced.current) return;
    elapsed.current += Math.min(delta, .05);
    scan.current.position.y = 2.82 + ((elapsed.current * .28) % 2.12);
  });
  return <group position={position} onClick={e => { e.stopPropagation(); onPick?.(); }} onPointerOver={e => { e.stopPropagation(); setHovered(true); }} onPointerOut={() => setHovered(false)}>
    {shell && <mesh geometry={shell} castShadow receiveShadow><meshStandardMaterial color={hovered ? palette.metal : palette.shell} metalness={.62} roughness={.36} /></mesh>}
    <mesh position={[0,3.9,-.5]}><planeGeometry args={[3.75,2.32]} /><meshBasicMaterial key={texture ? 'readout' : 'pending'} map={texture} toneMapped={false} /></mesh>
    <mesh ref={scan} position={[0,2.82,-.48]} raycast={() => null}><planeGeometry args={[3.72,.022]} /><meshBasicMaterial color={accent} transparent opacity={.16} depthWrite={false} toneMapped={false} /></mesh>
    <mesh position={[0,5.16,.32]}><boxGeometry args={[3.2,.05,.04]} /><meshBasicMaterial color={accent} toneMapped={false} /></mesh>
    <mesh position={[-1.3,2.65,.72]} rotation-x={-Math.PI/2}><cylinderGeometry args={[.14,.16,.1,12]} /><meshStandardMaterial color={palette.copper} metalness={.7} roughness={.25} /></mesh>
    <mesh position={[1.3,2.65,.72]} rotation-x={-Math.PI/2}><cylinderGeometry args={[.14,.16,.1,12]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={hovered ? 1 : .3} /></mesh>
  </group>;
}

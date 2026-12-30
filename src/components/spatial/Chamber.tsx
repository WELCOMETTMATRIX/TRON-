import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useScenePalette } from '@/components/Scene3DMaterials';

/** Abstract architectural diorama, with local surface textures and integrated light rails. */
export function Chamber({compact}:{compact:boolean}) {
  const p=useScenePalette();
  const lightA=useRef<THREE.PointLight>(null);
  const lightB=useRef<THREE.PointLight>(null);
  const railRef=useRef<THREE.MeshBasicMaterial>(null);
  const texture=useMemo(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const c=canvas.getContext('2d');
    if(c){c.fillStyle=p.floor;c.fillRect(0,0,256,256);c.strokeStyle=p.seam;c.lineWidth=2;
      for(let i=0;i<=256;i+=64){c.beginPath();c.moveTo(i,0);c.lineTo(i,256);c.moveTo(0,i);c.lineTo(256,i);c.stroke();}
      c.fillStyle=p.metal;c.globalAlpha=0.025;for(let y=8;y<256;y+=16)c.fillRect(0,y,256,1);}
    const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);t.anisotropy=4;return t;
  },[p.floor,p.seam,p.metal]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  useFrame(({clock})=>{
    const t=clock.getElapsedTime();
    const pulse=0.5+0.5*Math.sin(t*0.9);
    if(lightA.current) lightA.current.intensity=54+pulse*14;
    if(lightB.current) lightB.current.intensity=40+(1-pulse)*12;
    if(railRef.current) railRef.current.opacity=compact?0.16+pulse*0.08:0.82+pulse*0.18;
  });
  return <group position={[0,compact?-1:-0.4,-7]} rotation={[0.22,-0.28,-0.04]}>
    <mesh position={[0,-7,1]}><boxGeometry args={[27,0.8,16]}/><meshStandardMaterial map={texture} color={p.paper} metalness={0.05} roughness={0.9} envMapIntensity={0.25}/></mesh>
    <mesh position={[0,1,-6.8]}><boxGeometry args={[27,16,0.65]}/><meshStandardMaterial color={p.shell} roughness={0.8} metalness={0.25}/></mesh>
    <mesh position={[-13.3,1,1]}><boxGeometry args={[0.6,16,16]}/><meshStandardMaterial color={p.floor} roughness={0.6} metalness={0.3}/></mesh>
    {!compact&&Array.from({length:12},(_,i)=><mesh key={i} position={[-11+i*2,1,-6.35]}><boxGeometry args={[0.14,15,0.25]}/><meshStandardMaterial color={p.seam} metalness={0.6} roughness={0.35}/></mesh>)}
    {[-6.4,8.5].map((y,idx)=><mesh key={y} position={[0,y,-6.2]}><boxGeometry args={[25,0.045,0.1]}/><meshBasicMaterial ref={idx===0?railRef:null} color={p.light} toneMapped={false} transparent opacity={compact?0.18:0.9}/></mesh>)}
    <mesh position={[-12.8,-6.4,0.5]}><boxGeometry args={[0.06,0.06,14]}/><meshBasicMaterial color={p.light} toneMapped={false} transparent={compact} opacity={compact?0.18:1}/></mesh>
    <mesh position={[0,-6.45,7]}><boxGeometry args={[26,0.06,0.06]}/><meshBasicMaterial color={p.copper} toneMapped={false} transparent={compact} opacity={compact?0.22:1}/></mesh>
    <mesh position={[0,-6.4,0]}><boxGeometry args={[19,0.3,10]}/><meshStandardMaterial color={p.screen} roughness={0.45} metalness={0.65}/></mesh>
    <pointLight ref={lightA} position={[-10,-3,-3]} color={p.light} intensity={60} distance={28}/>
    <pointLight ref={lightB} position={[10,5,-3]} color={p.copper} intensity={45} distance={25}/>
  </group>;
}
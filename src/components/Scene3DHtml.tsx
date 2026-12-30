import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import * as THREE from "three";

/** Defer DOM-root disposal until the scene commit ends; never tear down a DOM root inside an R3F commit. */
export function SceneHtml({ children, position = [0, 0, 0], center = false, distanceFactor, zIndexRange = [20, 0], className, style }: {
  children: ReactNode; position?: [number, number, number]; center?: boolean;
  distanceFactor?: number; zIndexRange?: number[]; className?: string; style?: CSSProperties;
  transform?: boolean;
}) {
  const { gl, size } = useThree();
  const group = useRef<THREE.Group>(null);
  const element = useRef<HTMLDivElement | null>(null);
  const root = useRef<Root | null>(null);
  const vectors = useRef({ world: new THREE.Vector3(), projected: new THREE.Vector3() });
  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!host) return;
    const node = document.createElement("div");
    node.style.position = "absolute";
    node.style.top = "0";
    node.style.left = "0";
    node.style.pointerEvents = "none";
    host.appendChild(node);
    const domRoot = createRoot(node);
    root.current = domRoot;
    element.current = node;
    return () => {
      root.current = null;
      element.current = null;
      queueMicrotask(() => { domRoot.unmount(); node.remove(); });
    };
  }, [gl]);
  useEffect(() => {
    root.current?.render(<div className={className} style={style}>{children}</div>);
  });
  useFrame(({ camera }) => {
    if (!group.current || !element.current) return;
    const { world, projected } = vectors.current;
    group.current.getWorldPosition(world);
    projected.copy(world).project(camera);
    const node = element.current;
    node.style.display = projected.z > 1 || projected.z < -1 ? "none" : "block";
    const scale = distanceFactor ? Math.min(2, distanceFactor / Math.max(0.1, camera.position.distanceTo(world))) : 1;
    node.style.transform = `translate(${(projected.x * 0.5 + 0.5) * size.width}px,${(-projected.y * 0.5 + 0.5) * size.height}px)${center ? " translate(-50%,-50%)" : ""} scale(${scale})`;
    node.style.zIndex = String(zIndexRange[0] ?? 20);
  });
  return <group ref={group} position={position} />;
}
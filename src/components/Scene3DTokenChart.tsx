import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { CandlePanel, type CandleChart } from "./Scene3DCandles";

/** Single 7-day candlestick chart in the Home scene's 3D style, for token detail windows. */
export default function Scene3DTokenChart({ chart, color }: { chart: CandleChart; color: string }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0.5, 0.4, 4.6], fov: 50 }} gl={{ antialias: true }}>
      <color attach="background" args={["#0a0c0f"]} />
      <ambientLight intensity={0.5} />
      <Environment resolution={64}>
        <Lightformer intensity={1.4} position={[0, 4, 3]} scale={[10, 2, 1]} />
      </Environment>
      <gridHelper args={[12, 24, "#1f252c", "#151a1f"]} position={[0, -1.15, 0]} />
      <CandlePanel chart={chart} color={color} index={0} position={[0.6, 0, 0]} />
      <OrbitControls makeDefault enablePan={false} minDistance={3.5} maxDistance={10} enableDamping dampingFactor={0.08} />
    </Canvas>
  );
}

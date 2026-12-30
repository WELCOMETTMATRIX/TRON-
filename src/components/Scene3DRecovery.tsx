import { Component, useEffect, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

class SceneBoundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    if (this.state.failed) return <Recovery onRetry={this.props.onRetry} />;
    return this.props.children;
  }
}
function Recovery({ onRetry }: { onRetry: () => void }) {
  return <div role="alert" className="absolute inset-0 z-40 grid place-content-center gap-3 bg-background p-6 text-center text-foreground">
    <p>The 3D view was interrupted. Your market data is still available.</p>
    <Button variant="outline" onClick={onRetry}><RotateCcw /> Reload 3D view</Button>
  </div>;
}
export function Scene3DRecovery({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const lose = (event: Event) => { event.preventDefault(); setLost(true); };
    const restore = () => setLost(false);
    // Capture events from any canvas in this boundary, not unrelated views.
    const container = document.getElementById("market-scene");
    container?.addEventListener("webglcontextlost", lose, true);
    container?.addEventListener("webglcontextrestored", restore, true);
    return () => { container?.removeEventListener("webglcontextlost", lose, true); container?.removeEventListener("webglcontextrestored", restore, true); };
  }, []);
  return <SceneBoundary key={generation} onRetry={() => { setLost(false); setGeneration(value => value + 1); }}>
    {children}
    {lost && <Recovery onRetry={() => { setLost(false); setGeneration(value => value + 1); }} />}
  </SceneBoundary>;
}
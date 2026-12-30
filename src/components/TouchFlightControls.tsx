import { useEffect, useRef, type MutableRefObject } from "react";
import { ArrowDown, ArrowUp, Move, Scan, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { joystickAxis, resetFlightInput, type FlightInput } from "@/lib/flight-input";

function Stick({ label, icon: Icon, onMove }: { label: string; icon: typeof Move; onMove: (x: number, y: number) => void }) {
  const pointer = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  return <Button variant="outline" aria-label={label} title={label} className="h-24 w-24 rounded-full border-border bg-background/70 text-primary backdrop-blur touch-none select-none"
    onPointerDown={(event) => {
      if (pointer.current !== null) return;
      pointer.current = event.pointerId;
      origin.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
    }}
    onPointerMove={(event) => {
      if (event.pointerId !== pointer.current) return;
      onMove(joystickAxis(event.clientX - origin.current.x), joystickAxis(event.clientY - origin.current.y));
    }}
    onPointerUp={() => { pointer.current = null; onMove(0, 0); }}
    onPointerCancel={() => { pointer.current = null; onMove(0, 0); }}
    onLostPointerCapture={() => { pointer.current = null; onMove(0, 0); }}
  ><Icon className="size-6" /></Button>;
}

export function TouchFlightControls({ input }: { input: MutableRefObject<FlightInput> }) {
  useEffect(() => {
    const clear = () => resetFlightInput(input.current);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => { clear(); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", clear); };
  }, [input]);
  const hold = (label: string, Icon: typeof ArrowUp, action: "up" | "down" | "boost") => <Button key={action} variant="outline" size="icon" aria-label={label} title={label} className="size-11 touch-none select-none border-border bg-background/70 text-foreground backdrop-blur"
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); if (action === "boost") input.current.boost = true; else input.current.vertical = action === "up" ? 1 : -1; }}
    onPointerUp={() => { if (action === "boost") input.current.boost = false; else input.current.vertical = 0; }}
    onPointerCancel={() => { if (action === "boost") input.current.boost = false; else input.current.vertical = 0; }}
    onLostPointerCapture={() => { if (action === "boost") input.current.boost = false; else input.current.vertical = 0; }}
  ><Icon /></Button>;
  return <div className="touch-flight pointer-events-none absolute inset-x-4 bottom-8 z-30 flex items-end justify-between gap-3 pb-[env(safe-area-inset-bottom)]" aria-label="Touch flight controls">
    <div className="pointer-events-auto"><Stick label="Move camera" icon={Move} onMove={(x, y) => { input.current.x = x; input.current.forward = -y; }} /></div>
    <div className="pointer-events-auto flex flex-col gap-2">{hold("Fly up", ArrowUp, "up")}{hold("Fly down", ArrowDown, "down")}{hold("Fly faster", Zap, "boost")}</div>
    <div className="pointer-events-auto"><Stick label="Look around" icon={Scan} onMove={(x, y) => { input.current.lookX = x; input.current.lookY = y; }} /></div>
  </div>;
}
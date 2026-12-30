import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { resetFlightInput, type FlightInput } from '@/lib/flight-input';

/** Free-look rotates the target about the eye, not the eye about a distant target. */
export function FreeFlyControls({ speed = 65, input }: { speed?: number; input?: MutableRefObject<FlightInput> | undefined }) {
  const { camera, controls, gl } = useThree();
  const keys = useRef(new Set<string>()), velocity = useRef(new THREE.Vector3());
  const vectors = useMemo(() => ({ forward: new THREE.Vector3(), right: new THREE.Vector3(), desired: new THREE.Vector3(), step: new THREE.Vector3(), offset: new THREE.Vector3(), euler: new THREE.Euler(0,0,0,'YXZ') }), []);
  useEffect(() => {
    const canvas = gl.domElement;
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void; enabled: boolean } | null;
    let looking = false;
    canvas.tabIndex = 0;
    const clear = () => { keys.current.clear(); velocity.current.set(0,0,0); looking = false; if (input) resetFlightInput(input.current); if (orbit) orbit.enabled = true; };
    const down = (e: KeyboardEvent) => {
      if (document.activeElement !== canvas || e.target instanceof HTMLElement && (e.target.matches('input,textarea,select') || e.target.isContentEditable)) return;
      if (['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const start = (e: PointerEvent) => {
      canvas.focus();
      if (e.button !== 2 || !orbit) return;
      e.stopImmediatePropagation(); looking = true; orbit.enabled = false;
      vectors.euler.setFromQuaternion(camera.quaternion, 'YXZ');
      canvas.setPointerCapture(e.pointerId);
    };
    const look = (e: PointerEvent) => {
      if (!looking || !orbit) return;
      e.stopImmediatePropagation();
      vectors.euler.y -= e.movementX * 0.002;
      vectors.euler.x = THREE.MathUtils.clamp(vectors.euler.x - e.movementY * 0.002, -Math.PI/2 + 0.01, Math.PI/2 - 0.01);
      const distance = Math.max(1, camera.position.distanceTo(orbit.target));
      vectors.offset.set(0,0,-1).applyEuler(vectors.euler).multiplyScalar(distance);
      orbit.target.copy(camera.position).add(vectors.offset); orbit.update();
    };
    const end = () => { looking = false; if (orbit) orbit.enabled = true; };
    const context = (e: Event) => e.preventDefault();
    window.addEventListener('keydown',down); window.addEventListener('keyup',up); window.addEventListener('blur',clear); document.addEventListener('visibilitychange',clear);
    canvas.addEventListener('blur',clear); canvas.addEventListener('pointerdown',start,true); canvas.addEventListener('pointermove',look,true);
    window.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end); canvas.addEventListener('contextmenu',context);
    return () => { clear(); window.removeEventListener('keydown',down); window.removeEventListener('keyup',up); window.removeEventListener('blur',clear); document.removeEventListener('visibilitychange',clear); canvas.removeEventListener('blur',clear); canvas.removeEventListener('pointerdown',start,true); canvas.removeEventListener('pointermove',look,true); window.removeEventListener('pointerup',end); canvas.removeEventListener('pointercancel',end); canvas.removeEventListener('contextmenu',context); };
  }, [camera, controls, gl, vectors, input]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05), held = keys.current;
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (!orbit?.target) return;
    const { forward, right, desired, step } = vectors;
    const touch = input?.current;
    if (touch && (touch.lookX || touch.lookY)) {
      vectors.euler.setFromQuaternion(camera.quaternion, 'YXZ');
      vectors.euler.y -= touch.lookX * dt * 1.8;
      vectors.euler.x = THREE.MathUtils.clamp(vectors.euler.x - touch.lookY * dt * 1.8, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
      vectors.offset.set(0, 0, -1).applyEuler(vectors.euler).multiplyScalar(Math.max(1, camera.position.distanceTo(orbit.target)));
      orbit.target.copy(camera.position).add(vectors.offset);
      orbit.update();
    }
    camera.getWorldDirection(forward); right.set(1,0,0).applyQuaternion(camera.quaternion);
    desired.set(0,0,0);
    if (touch) { desired.addScaledVector(forward, touch.forward); desired.addScaledVector(right, touch.x); desired.y += touch.vertical; }
    if (held.has('KeyW') || held.has('ArrowUp')) desired.add(forward);
    if (held.has('KeyS') || held.has('ArrowDown')) desired.sub(forward);
    if (held.has('KeyD') || held.has('ArrowRight')) desired.add(right);
    if (held.has('KeyA') || held.has('ArrowLeft')) desired.sub(right);
    if (held.has('KeyE') || held.has('Space')) desired.y += 1;
    if (held.has('KeyQ')) desired.y -= 1;
    const multiplier = touch?.boost || held.has('ShiftLeft') || held.has('ShiftRight') ? 5 : held.has('ControlLeft') || held.has('ControlRight') ? 0.25 : 1;
    desired.clampLength(0, 1).multiplyScalar(speed * multiplier);
    velocity.current.lerp(desired, 1 - Math.exp(-8 * dt));
    if (velocity.current.lengthSq() < 0.0001) return;
    step.copy(velocity.current).multiplyScalar(dt);
    if (camera.position.y + step.y < 0.6) step.y = 0.6 - camera.position.y;
    camera.position.add(step); orbit.target.add(step); orbit.update();
  });
  return null;
}
export type FlightInput = { x: number; forward: number; vertical: number; lookX: number; lookY: number; boost: boolean };
export const createFlightInput = (): FlightInput => ({ x: 0, forward: 0, vertical: 0, lookX: 0, lookY: 0, boost: false });
export function resetFlightInput(input: FlightInput) { Object.assign(input, createFlightInput()); }
export function joystickAxis(distance: number, radius = 36) {
  if (!Number.isFinite(distance) || radius <= 0) return 0;
  const value = Math.max(-1, Math.min(1, distance / radius));
  return Math.abs(value) < 0.1 ? 0 : value;
}
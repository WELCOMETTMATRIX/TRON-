import { describe, expect, it } from "vitest";
import { createFlightInput, joystickAxis, resetFlightInput } from "@/lib/flight-input";
describe("touch flight input", () => {
  it("bounds touch movement and ignores invalid coordinates", () => {
    expect(joystickAxis(72)).toBe(1);
    expect(joystickAxis(-72)).toBe(-1);
    expect(joystickAxis(18)).toBe(0.5);
    expect(joystickAxis(Number.NaN)).toBe(0);
  });
  it("stops all movement and rotation after interruption", () => {
    const input = { x: 1, forward: 1, vertical: 1, lookX: 1, lookY: 1, boost: true };
    resetFlightInput(input);
    expect(input).toEqual(createFlightInput());
    expect(input.vertical).toBe(0);
    expect(input.boost).toBe(false);
  });
});
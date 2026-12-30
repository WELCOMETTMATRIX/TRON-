import { useMemo } from "react";

/** Read semantic scene colors once after the client-only Canvas mounts. */
export function useScenePalette() {
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const read = (role: string) => css.getPropertyValue(`--scene-${role}`).trim();
    return {
      room: read("room"), floor: read("floor"), inset: read("floor-inset"),
      seam: read("seam"), metal: read("metal"), shell: read("shell"),
      screen: read("screen"), paper: read("paper"), light: read("light"),
      copper: read("copper"), up: read("up"), down: read("down"),
    };
  }, []);
}
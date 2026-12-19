import type { PointerEvent } from "react";

/** Handlers that end a hover. A finger lifting also counts as leaving, so on
 * touch the detail stays until a tap on empty space or a scroll. Pass false
 * for `emptySpace` when the element itself is the mark being hovered. */
export function hoverEnd(clear: () => void, emptySpace = true) {
  return {
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType !== "touch") clear();
    },
    onPointerCancel: clear,
    onPointerDown: (e: PointerEvent) => {
      if (emptySpace && e.pointerType === "touch" && e.target === e.currentTarget) clear();
    },
  };
}

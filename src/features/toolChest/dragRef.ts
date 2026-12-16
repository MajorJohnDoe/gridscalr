import type { ToolChestSource } from "./model/sourceFilter";

/** Shared pointer-drag reference for tile moves and drop-on-canvas placement. */
export interface TileDragRef {
  source: ToolChestSource | "starter";
  setId: string;
  toolId: string;
}

let dragRef: TileDragRef | null = null;

export function setTileDragRef(ref: TileDragRef | null): void {
  dragRef = ref;
}

export function getTileDragRef(): TileDragRef | null {
  return dragRef;
}

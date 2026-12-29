import { LayerItemDragController } from "../../features/layerTree";
import { moveItemsToLayer } from "../../model/layers";
import { selectionKey } from "../../model/selection";
import type { SelectionRef } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../toast";
import { expandLayerIds, layerView } from "./state";

/**
 * Host wiring for dragging one item row onto another layer in the Layers panel.
 *
 * The drop is one `mutateIfChanged` call, so a successful move is one undo step
 * and one store notification: the canvas redraws and the panel refreshes from
 * the same mutation. The item keeps its ID and data; only its layer changes.
 * The target layer is opened so the moved row is visible, and the moved item
 * becomes the selection so Properties follows it.
 */

export const layerItemDragController = new LayerItemDragController({
  project: () => store.project,
  canDrag: () => !store.readOnly,
  apply: (ref: SelectionRef, targetLayerId: string) => {
    const moved = store.mutateIfChanged(
      (project) => moveItemsToLayer(project, [ref], targetLayerId).moved === 1,
      "layers",
    );
    if (!moved) return false;
    const nextRef = { layerId: targetLayerId, itemId: ref.itemId };
    expandLayerIds([targetLayerId]);
    layerView.focusLayerId = targetLayerId;
    layerView.focusItemId = ref.itemId;
    layerView.itemAnchor = selectionKey(nextRef);
    store.setSelection(nextRef);
    return true;
  },
  notify: (message, kind) => toast(message, kind),
});

export function bindLayerItemDrag(list: HTMLElement, scroll: HTMLElement): void {
  layerItemDragController.bindList(list, scroll);
}

export function detachLayerItemDrag(): void {
  layerItemDragController.detach();
}

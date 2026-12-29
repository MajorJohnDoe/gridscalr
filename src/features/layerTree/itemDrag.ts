import { t } from "../../i18n";
import type { Project, SelectionRef } from "../../model/types";
import { LiveRegion, ListDragFeedback, PointerRowDrag } from "../listInteraction";
import {
  itemDragStartRejection,
  itemDropLabelAbove,
  itemDropTargetId,
  itemLayerMoveRejection,
  itemSourceKind,
  itemTargetHidden,
  type ItemLayerMoveRejection,
  type LayerDropRect,
} from "./itemMove";
import { ListAutoScroll } from "./scroll";

/**
 * Pointer drag for one item row onto another layer in the Layers panel.
 *
 * The row is moved onto a layer header/node, not to an insertion line: valid
 * targets highlight in the accent colour with a "Move to" label, refused targets
 * highlight in the danger colour and state the reason (wrong kind, locked or
 * already there). Releasing on a refused or missing target leaves the project
 * untouched; a successful drop is one host apply call, which the caller turns
 * into one undo step. The shared `PointerRowDrag` keeps the gesture consistent
 * with Pages and the layer tree, including Escape cancellation.
 */

export interface LayerItemDragControllerOptions {
  project: () => Pick<Project, "layers"> | null;
  canDrag: () => boolean;
  /** Applies one validated move; returns true when the item changed layer. */
  apply: (ref: SelectionRef, targetLayerId: string) => boolean;
  /** Visible warning for a refused start or drop. */
  notify?: (message: string, kind: "warning" | "info") => void;
  rowSelector?: string;
  targetSelector?: string;
}

interface ResolvedTarget {
  node: HTMLElement;
  layerId: string;
  name: string;
  rejection: ItemLayerMoveRejection | null;
  hidden: boolean;
  sourceKind: "measure" | "draw";
}

interface ActiveTarget {
  node: HTMLElement;
  label: HTMLElement;
  message: string;
}

function refFromRow(row: HTMLElement): SelectionRef | null {
  const layerId = row.dataset.layerId;
  const itemId = row.dataset.itemId;
  return layerId && itemId ? { layerId, itemId } : null;
}

function rejectionMessage(
  rejection: ItemLayerMoveRejection,
  sourceKind: "measure" | "draw",
): string {
  if (rejection === "kind") {
    return t(
      sourceKind === "measure" ? "layer.dropMeasureKindRejected" : "layer.dropDrawingKindRejected",
    );
  }
  if (rejection === "lockedItem") return t("layer.dropLockedItemRejected");
  if (rejection === "lockedTarget") return t("layer.dropLockedTargetRejected");
  if (rejection === "same") return t("layer.dropItemSameRejected");
  return t("layer.dropItemUnknownRejected");
}

function rejectionLabel(rejection: ItemLayerMoveRejection, sourceKind: "measure" | "draw"): string {
  if (rejection === "kind") {
    return t(
      sourceKind === "measure" ? "layer.dropMeasureKindLabel" : "layer.dropDrawingKindLabel",
    );
  }
  if (rejection === "lockedTarget") return t("layer.dropLockedTargetLabel");
  if (rejection === "same") return t("layer.dropItemSameRejected");
  if (rejection === "lockedItem") return t("layer.dropLockedItemRejected");
  return t("layer.dropItemUnknownLabel");
}

export class LayerItemDragController {
  private readonly feedback = new ListDragFeedback();
  private readonly announcer = new LiveRegion("layer-item-announcer");
  private readonly scroller = new ListAutoScroll();
  private readonly pointer: PointerRowDrag;
  private list: HTMLElement | null = null;
  private scroll: HTMLElement | null = null;
  private dragging: SelectionRef | null = null;
  private target: ActiveTarget | null = null;

  constructor(private readonly options: LayerItemDragControllerOptions) {
    this.pointer = new PointerRowDrag({
      rowSelector: options.rowSelector ?? ".layer-item-row",
      canStart: () => this.options.canDrag(),
      onStart: (row) => this.beginDrag(row),
      onMove: (x, y) => this.dragOver(x, y),
      onDrop: (x, y) => this.drop(x, y),
      onCancel: () => this.clearDragState(),
      feedback: this.feedback,
      heldRows: () => this.movedRows(),
    });
  }

  bindList(list: HTMLElement, scroll: HTMLElement): void {
    this.release();
    this.list = list;
    this.scroll = scroll;
    this.pointer.bind(list);
  }

  /** Clears transient drag chrome after the panel re-rendered. */
  afterRender(): void {
    this.feedback.hide();
    this.clearTarget();
  }

  detach(): void {
    this.release();
  }

  private rows(): HTMLElement[] {
    if (!this.list) return [];
    return [
      ...this.list.querySelectorAll<HTMLElement>(this.options.rowSelector ?? ".layer-item-row"),
    ];
  }

  private targetNodes(): HTMLElement[] {
    if (!this.list) return [];
    return [
      ...this.list.querySelectorAll<HTMLElement>(this.options.targetSelector ?? ".layer-node"),
    ].filter((node) => Boolean(node.dataset.layerId));
  }

  private movedRows(): HTMLElement[] {
    const dragging = this.dragging;
    if (!this.list || !dragging) return [];
    return this.rows().filter((row) => {
      const ref = refFromRow(row);
      return ref?.layerId === dragging.layerId && ref.itemId === dragging.itemId;
    });
  }

  private beginDrag(row: HTMLElement): boolean {
    if (!this.options.canDrag()) return false;
    const ref = refFromRow(row);
    const project = this.options.project();
    if (!ref || !project) return false;
    const rejection = itemDragStartRejection(project, ref);
    if (rejection) {
      const message = rejectionMessage(rejection, itemSourceKind(project, ref));
      this.announcer.announce(message);
      this.options.notify?.(message, "warning");
      return false;
    }
    this.dragging = ref;
    return true;
  }

  private isInsideList(clientX: number, clientY: number): boolean {
    const list = this.list;
    if (!list) return false;
    const rect = list.getBoundingClientRect();
    return (
      clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
    );
  }

  private resolveTarget(clientX: number, clientY: number): ResolvedTarget | null {
    const ref = this.dragging;
    const project = this.options.project();
    if (!ref || !project || !this.isInsideList(clientX, clientY)) return null;
    const nodes = this.targetNodes();
    const rects: LayerDropRect[] = nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return {
        id: node.dataset.layerId ?? "",
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
      };
    });
    const layerId = itemDropTargetId(rects, clientX, clientY);
    if (!layerId) return null;
    const node = nodes.find((entry) => entry.dataset.layerId === layerId);
    if (!node) return null;
    const rejection = itemLayerMoveRejection(project, ref, layerId);
    return {
      node,
      layerId,
      name: project.layers.find((layer) => layer.id === layerId)?.name ?? "",
      rejection,
      hidden: !rejection && itemTargetHidden(project, ref, layerId),
      sourceKind: itemSourceKind(project, ref),
    };
  }

  private dragOver(clientX: number, clientY: number): null {
    if (!this.dragging || !this.options.canDrag() || !this.options.project()) {
      this.clearTarget();
      return null;
    }
    if (!this.isInsideList(clientX, clientY)) {
      this.clearTarget();
      this.scroller.stop();
      return null;
    }
    this.scroller.update(this.scroll, clientY);
    const resolved = this.resolveTarget(clientX, clientY);
    if (!resolved) {
      this.clearTarget();
      return null;
    }
    this.showTarget(resolved);
    return null;
  }

  private showTarget(resolved: ResolvedTarget): void {
    const valid = resolved.rejection === null;
    const message = valid
      ? t(resolved.hidden ? "layer.dropItemMoveHidden" : "layer.dropItemMove")
      : rejectionLabel(resolved.rejection as ItemLayerMoveRejection, resolved.sourceKind);
    if (this.target?.node === resolved.node && this.target.message === message) return;
    this.clearTarget();
    const node = resolved.node;
    node.classList.add(valid ? "is-item-drop-target" : "is-item-drop-reject");
    const row = node.querySelector<HTMLElement>(".layer-row") ?? node;
    const rowRect = row.getBoundingClientRect();
    const viewportRect = this.scroll?.getBoundingClientRect() ?? this.list?.getBoundingClientRect();
    const placeAbove = Boolean(viewportRect && itemDropLabelAbove(rowRect, viewportRect));
    const label = document.createElement("span");
    label.className = `layer-item-drop-label ${valid ? "is-valid" : "is-reject"}${
      placeAbove ? " is-above" : ""
    }`;
    label.textContent = message;
    row.append(label);
    this.target = { node, label, message };
  }

  private clearTarget(): void {
    const target = this.target;
    if (!target) return;
    target.node.classList.remove("is-item-drop-target", "is-item-drop-reject");
    target.label.remove();
    this.target = null;
  }

  private drop(clientX: number, clientY: number): void {
    const ref = this.dragging;
    const resolved = ref ? this.resolveTarget(clientX, clientY) : null;
    this.clearDragState();
    if (!ref || !resolved) return;
    if (resolved.rejection) {
      const message = rejectionMessage(resolved.rejection, resolved.sourceKind);
      this.announcer.announce(message);
      if (resolved.rejection !== "same") this.options.notify?.(message, "warning");
      return;
    }
    if (!this.options.apply(ref, resolved.layerId)) {
      const message = t("layer.dropItemUnknownRejected");
      this.announcer.announce(message);
      this.options.notify?.(message, "warning");
      return;
    }
    const message = t(resolved.hidden ? "layer.itemMovedToHidden" : "layer.itemMovedTo", {
      name: resolved.name,
    });
    this.announcer.announce(message);
    if (resolved.hidden) this.options.notify?.(message, "warning");
  }

  private clearDragState(): void {
    this.dragging = null;
    this.feedback.hide();
    this.feedback.releaseHeld();
    this.clearTarget();
    this.scroller.stop();
  }

  private release(): void {
    this.pointer.detach();
    this.scroller.stop();
    this.feedback.destroy();
    this.clearTarget();
    this.dragging = null;
    this.list = null;
    this.scroll = null;
  }
}

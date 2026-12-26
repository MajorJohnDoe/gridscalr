/**
 * Focus and scroll preservation for the quantities table across in-place
 * rerenders (filter changes, selection revalidation). Keeps keyboard focus
 * on the same row, row trace button, KPI trace or table region without
 * scrolling the table back to the top.
 */

interface TableFocus {
  kind: "row" | "rowTrace" | "kpi" | "table";
  key?: string;
  trace?: string;
}

export interface CapturedTable {
  scrollTop: number;
  scrollLeft: number;
  focus: TableFocus | null;
}

export function captureTable(body: HTMLElement, rail: HTMLElement | null): CapturedTable {
  const active = document.activeElement;
  let focus: TableFocus | null = null;
  const inside =
    active instanceof HTMLElement &&
    (body.contains(active) || Boolean(rail && rail.contains(active)));
  if (inside) {
    const row = active.closest<HTMLElement>("tr[data-order-row-key]");
    if (row?.dataset.orderRowKey) {
      if (active === row) focus = { kind: "row", key: row.dataset.orderRowKey };
      else if (active.closest(".quantity-order-trace")) {
        focus = { kind: "rowTrace", key: row.dataset.orderRowKey };
      }
    } else if (active.matches(".quantity-kpi-trace")) {
      focus = { kind: "kpi", trace: active.dataset.quantityTrace ?? "" };
    } else if (active.matches(".quantity-table-wrap")) {
      focus = { kind: "table" };
    }
  }
  const wrap = body.querySelector<HTMLElement>(".quantity-table-wrap");
  return {
    scrollTop: wrap?.scrollTop ?? 0,
    scrollLeft: wrap?.scrollLeft ?? 0,
    focus,
  };
}

export function restoreTable(body: HTMLElement, captured: CapturedTable): void {
  const wrap = body.querySelector<HTMLElement>(".quantity-table-wrap");
  if (wrap) {
    wrap.scrollTop = captured.scrollTop;
    wrap.scrollLeft = captured.scrollLeft;
  }
  const focus = captured.focus;
  if (!focus) return;
  let target: HTMLElement | null;
  if (focus.kind === "row" || focus.kind === "rowTrace") {
    const row =
      [...body.querySelectorAll<HTMLElement>("tr[data-order-row-key]")].find(
        (node) => node.dataset.orderRowKey === focus.key,
      ) ?? null;
    target =
      focus.kind === "row"
        ? row
        : (row?.querySelector<HTMLElement>(".quantity-order-trace") ?? row);
    if (!target) target = wrap;
  } else if (focus.kind === "kpi") {
    target =
      [...body.querySelectorAll<HTMLElement>(".quantity-kpi-trace")].find(
        (node) => node.dataset.quantityTrace === focus.trace,
      ) ?? null;
  } else {
    target = wrap;
  }
  target?.focus({ preventScroll: true });
}

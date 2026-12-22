import { v5Input } from "../../dialogHost";

/** V5 numeric input shared by the schedule placement and row-range forms. */
export function placementNumberInput(
  value: string,
  min: number,
  max: number,
  label: string,
  className = "",
): HTMLInputElement {
  const input = v5Input("number", value, {
    ariaLabel: label,
    min: String(min),
    max: String(max),
    step: "1",
  });
  if (className) input.classList.add(className);
  return input;
}

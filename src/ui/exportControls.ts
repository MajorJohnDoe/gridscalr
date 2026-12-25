import { v5Check } from "../features/dialogHost";

export function exportCheckbox(
  label: string,
  note: string,
  checked: boolean,
): {
  row: HTMLElement;
  input: HTMLInputElement;
} {
  const check = v5Check(label, checked, () => undefined, { help: note });
  return { row: check.element, input: check.input };
}

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { colorInputControl, colorSwatchGroup } from "../src/ui/colorSwatches";

afterEach(() => {
  document.body.replaceChildren();
});

describe("shared dialog colour swatch controls", () => {
  it("renders a labelled radio group with visible selection semantics and localized names", () => {
    const onChange = vi.fn();
    const group = colorSwatchGroup({
      name: "test-colour",
      ariaLabel: t("dialogColor.presets"),
      choices: [
        { value: "", label: t("toolChest.setColorNone"), none: true },
        { value: "#f2a93b", label: t("color.orange") },
        { value: "#4cc9f0", label: t("color.blue") },
      ],
      value: "#f2a93b",
      showLabels: true,
      onChange,
    });
    document.body.append(group.element);

    expect(group.element.getAttribute("role")).toBe("radiogroup");
    expect(group.element.getAttribute("aria-label")).toBe(t("dialogColor.presets"));
    expect(group.element.classList.contains("has-labels")).toBe(true);
    const radios = [...group.element.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios).toHaveLength(3);
    expect(new Set(radios.map((input) => input.name))).toEqual(new Set(["test-colour"]));
    expect(radios.map((input) => input.getAttribute("aria-label"))).toEqual([
      t("toolChest.setColorNone"),
      t("color.orange"),
      t("color.blue"),
    ]);
    expect(radios[1]!.checked).toBe(true);
    expect(radios[0]!.checked).toBe(false);
    expect(group.element.querySelectorAll(".d-color-check")).toHaveLength(3);
    expect(
      group.element
        .querySelector<HTMLElement>(".d-color-choice.is-none .d-color-swatch")
        ?.style.getPropertyValue("--swatch"),
    ).toBe("");
    expect(
      [...group.element.querySelectorAll<HTMLElement>(".d-color-choice .d-color-swatch")].map(
        (swatch) => swatch.style.getPropertyValue("--swatch"),
      ),
    ).toEqual(["", "#f2a93b", "#4cc9f0"]);
    expect(
      [...group.element.querySelectorAll(".d-color-choice-name")].map((n) => n.textContent),
    ).toEqual([t("toolChest.setColorNone"), t("color.orange"), t("color.blue")]);

    radios[2]!.checked = true;
    radios[2]!.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onChange).toHaveBeenCalledWith("#4cc9f0");

    group.setValue("#f2a93b");
    expect(radios[1]!.checked).toBe(true);
    expect(radios[2]!.checked).toBe(false);
    group.setValue("#123456");
    expect(radios.some((input) => input.checked)).toBe(false);
    group.focus();
    expect(document.activeElement).toBe(radios[0]);
  });

  it("disables every choice when the group is disabled", () => {
    const group = colorSwatchGroup({
      name: "disabled-colour",
      ariaLabel: t("dialogColor.presets"),
      choices: [{ value: "#f2a93b", label: t("color.orange") }],
      value: "#f2a93b",
      disabled: true,
      onChange: () => undefined,
    });
    expect(
      [...group.element.querySelectorAll<HTMLInputElement>('input[type="radio"]')].every(
        (input) => input.disabled,
      ),
    ).toBe(true);
  });

  it("builds a labelled colour picker with eyedropper and normalized hex readout", () => {
    const onChange = vi.fn();
    const field = colorInputControl({
      id: "measure-colour",
      label: t("preferences.layers.measure"),
      value: "#F70808",
      fallback: "#f2a93b",
      showLabel: true,
      onChange,
    });
    document.body.append(field.element);

    const label = field.element.querySelector<HTMLLabelElement>("label")!;
    expect(label.textContent).toBe(t("preferences.layers.measure"));
    expect(label.htmlFor).toBe("measure-colour");
    expect(field.input.id).toBe("measure-colour");
    expect(field.input.type).toBe("color");
    expect(field.input.value).toBe("#f70808");
    expect(field.input.getAttribute("aria-label")).toBe(t("preferences.layers.measure"));
    expect(field.readout.textContent).toBe("#f70808");
    expect(field.readout.getAttribute("aria-label")).toBe(t("dialogColor.code"));
    expect(field.element.querySelector(".color-pick")).not.toBeNull();
    // The label is a sibling, never wrapping the input or the eyedropper button.
    expect(label.querySelector("input, button")).toBeNull();

    field.input.value = "#123456";
    field.input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(field.readout.textContent).toBe("#123456");
    expect(onChange).toHaveBeenCalledWith("#123456");

    expect(field.setValue("#ABCDEF")).toBe("#abcdef");
    expect(field.input.value).toBe("#abcdef");
    expect(field.readout.textContent).toBe("#abcdef");
    expect(field.setValue("not-a-colour")).toBe("#f2a93b");
    expect(field.readout.textContent).toBe("#f2a93b");
  });
});

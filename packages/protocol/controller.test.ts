import { describe, expect, it } from "vitest";
import {
  CONTROLLER_COMPONENT_TYPES,
  validateControllerInput,
  validateControllerLayout,
  type LayoutComponent,
} from "./controller";
import { CONTROLLER_COMPONENTS } from "./manifest";

describe("validateControllerLayout", () => {
  const valid = {
    id: "race",
    orientation: "landscape",
    components: [
      { id: "lap", type: "label", text: "Lap 1/3" },
      { id: "move", type: "joystick", label: "Steer" },
      { id: "boost", type: "button", label: "Boost", icon: "⚡", size: "large" },
      { id: "menu", type: "dpad", label: "Menu" },
    ],
  };

  it("accepts a valid layout", () => {
    expect(validateControllerLayout(valid)).toEqual([]);
  });

  it("rejects something that is not an object", () => {
    expect(validateControllerLayout(null)).toEqual(["layout must be an object"]);
    expect(validateControllerLayout([])).toEqual(["layout must be an object"]);
  });

  it("requires an id and an array of components", () => {
    expect(validateControllerLayout({ components: "nope" })).toEqual([
      "layout.id must be a non-empty string",
      "layout.components must be an array",
    ]);
  });

  it("rejects an unknown orientation", () => {
    expect(validateControllerLayout({ ...valid, orientation: "upside-down" })).toContain(
      'layout.orientation must be "portrait" or "landscape"'
    );
  });

  it("rejects duplicate ids, unknown types and missing labels", () => {
    const errors = validateControllerLayout({
      id: "bad",
      components: [
        { id: "a", type: "button", label: "A" },
        { id: "a", type: "button", label: "Again" },
        { id: "b", type: "laser" },
        { id: "c", type: "button" },
        { id: "d", type: "label" },
        { id: "", type: "dpad", label: "Pad" },
        "not an object",
        { id: "e", type: "button", label: "E", size: "huge" },
      ],
    });
    expect(errors).toEqual([
      'components[1].id "a" is used twice',
      'components[2].type "laser" is not a known component type',
      "components[3].label is required: screen readers read it",
      "components[4].text must be a string",
      "components[5].id must be a non-empty string",
      "components[6] must be an object",
      'components[7].size must be "normal" or "large"',
    ]);
  });
});

describe("validateControllerInput", () => {
  const button: LayoutComponent = { id: "a", type: "button", label: "A" };
  const dpad: LayoutComponent = { id: "pad", type: "dpad", label: "Move" };
  const joystick: LayoutComponent = { id: "stick", type: "joystick", label: "Steer" };
  const label: LayoutComponent = { id: "score", type: "label", text: "0" };

  it("checks button values", () => {
    expect(validateControllerInput(button, { pressed: true })).toBe(true);
    expect(validateControllerInput(button, { pressed: false })).toBe(true);
    expect(validateControllerInput(button, { pressed: "yes" })).toBe(false);
  });

  it("checks d-pad values", () => {
    expect(validateControllerInput(dpad, { direction: "left" })).toBe(true);
    expect(validateControllerInput(dpad, { direction: null })).toBe(true);
    expect(validateControllerInput(dpad, { direction: "diagonal" })).toBe(false);
  });

  it("checks joystick values stay within [-1, 1]", () => {
    expect(validateControllerInput(joystick, { x: 0.4, y: -1 })).toBe(true);
    expect(validateControllerInput(joystick, { x: 1.2, y: 0 })).toBe(false);
    expect(validateControllerInput(joystick, { x: Number.NaN, y: 0 })).toBe(false);
    expect(validateControllerInput(joystick, { x: 0 })).toBe(false);
  });

  it("rejects inputs on labels, disabled or hidden components, and non-objects", () => {
    expect(validateControllerInput(label, { pressed: true })).toBe(false);
    expect(validateControllerInput({ ...button, disabled: true }, { pressed: true })).toBe(false);
    expect(validateControllerInput({ ...button, hidden: true }, { pressed: true })).toBe(false);
    expect(validateControllerInput(button, "pressed")).toBe(false);
  });
});

describe("CONTROLLER_COMPONENT_TYPES", () => {
  it("only contains components declared in the manifest schema", () => {
    for (const type of CONTROLLER_COMPONENT_TYPES) {
      expect(CONTROLLER_COMPONENTS).toContain(type);
    }
  });
});

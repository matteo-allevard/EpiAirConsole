import { describe, expect, it } from "vitest";
import {
  checkInput,
  CONTROLLER_COMPONENTS,
  CONTROLLER_COMPONENT_TYPES,
  MAX_LAYOUT_COMPONENTS,
  MAX_VIBRATION_MS,
  parseFeedback,
  parseInputValue,
  parseLayout,
  type ControllerLayout,
} from "./controller";

const layout: ControllerLayout = {
  id: "preparation",
  orientation: "portrait",
  components: [
    { id: "mana", type: "label", text: "Mana: 5" },
    { id: "floor", type: "choice", label: "Floor", options: ["Floor 1", "Floor 2", "Floor 3"] },
    { id: "tank", type: "button", label: "Place a Tank", icon: "▲", size: "large" },
    { id: "ready", type: "button", label: "Ready", disabled: true },
    { id: "secret", type: "button", label: "Secret", hidden: true },
    { id: "move", type: "joystick", label: "Move" },
    { id: "pad", type: "dpad", label: "Direction" },
    { id: "say", type: "text", label: "Say something", maxLength: 10, placeholder: "Hi" },
    { id: "zone", type: "touch", label: "Touch zone" },
    { id: "canvas", type: "draw", label: "Drawing" },
    { id: "tilt", type: "motion", label: "Tilt the phone" },
    { id: "team", type: "list", items: ["Alice", "Bob"] },
    { id: "map", type: "image", src: "images/map.png", alt: "Map of the dungeon" },
    { id: "clock", type: "timer", seconds: 30 },
  ],
};

function errorsOf(value: unknown): string[] {
  const result = parseLayout(value);
  return result.ok ? [] : result.errors;
}

function withComponent(component: Record<string, unknown>): unknown {
  return { id: "test", components: [component] };
}

describe("parseLayout", () => {
  it("accepts every component type", () => {
    expect(parseLayout(layout)).toEqual({ ok: true, layout });
    const empty = { id: "empty", components: [] };
    expect(parseLayout(empty)).toEqual({ ok: true, layout: empty });
  });

  it("refuses what is not a layout", () => {
    expect(errorsOf(null)).toEqual(["the layout must be an object"]);
    expect(errorsOf([])).toEqual(["the layout must be an object"]);
    expect(errorsOf({ id: "x", components: "button" })).toEqual(["components must be a list"]);
    expect(errorsOf({ id: "x", components: [], name: "x" })).toEqual(['unknown field "name"']);
    expect(
      errorsOf({
        id: "x",
        components: Array.from({ length: MAX_LAYOUT_COMPONENTS + 1 }, (_, i) => ({
          id: `t${i}`,
          type: "timer",
          seconds: 1,
        })),
      })
    ).toEqual([`components must have at most ${MAX_LAYOUT_COMPONENTS} items`]);
  });

  it("needs a layout id and a known orientation", () => {
    expect(errorsOf({ components: [] })).toEqual([
      "id must be a non-empty string of at most 64 characters",
    ]);
    expect(errorsOf({ id: "", components: [] })).toHaveLength(1);
    expect(errorsOf({ id: "x", orientation: "upside-down", components: [] })).toEqual([
      'orientation must be "portrait" or "landscape"',
    ]);
  });

  it("names the component of each problem", () => {
    expect(errorsOf(withComponent({ type: "laser" }))[0]).toMatch(
      /^components\[0\] \(laser\): unknown type "laser", expected one of button, /
    );
    expect(errorsOf({ id: "x", components: ["button"] })).toEqual([
      "components[0]: is not an object",
    ]);
  });

  it("needs an id and a label on every interactive component", () => {
    expect(errorsOf(withComponent({ type: "button" }))).toEqual([
      "components[0] (button): id must be a non-empty string of at most 64 characters",
      "components[0] (button): label must be a non-empty string, read by screen readers",
    ]);
    expect(errorsOf(withComponent({ type: "joystick", id: "move", label: " " }))).toEqual([
      'components[0] (joystick "move"): label must be a non-empty string, read by screen readers',
    ]);
  });

  it("needs an id on display components too", () => {
    expect(errorsOf(withComponent({ type: "label", text: "Score" }))).toEqual([
      "components[0] (label): id must be a non-empty string of at most 64 characters",
    ]);
  });

  it("refuses the same id twice, even on a display component", () => {
    expect(
      errorsOf({
        id: "x",
        components: [
          { type: "label", id: "a", text: "A" },
          { type: "button", id: "a", label: "A" },
        ],
      })
    ).toEqual(['components[1] (button "a"): id "a" is used twice']);
  });

  it("refuses fields a type does not have", () => {
    expect(errorsOf(withComponent({ type: "button", id: "b", label: "B", text: "x" }))).toEqual([
      'components[0] (button "b"): unknown field "text" for a button',
    ]);
  });

  it("checks disabled and hidden", () => {
    expect(
      errorsOf(withComponent({ type: "button", id: "b", label: "B", disabled: "yes" }))
    ).toEqual(['components[0] (button "b"): disabled must be true or false']);
    expect(errorsOf(withComponent({ type: "timer", id: "t", seconds: 3, hidden: 1 }))).toEqual([
      'components[0] (timer "t"): hidden must be true or false',
    ]);
  });

  it.each([
    [
      { type: "button", id: "b", label: "B", icon: "a very long icon" },
      "icon must be a short string",
    ],
    [{ type: "button", id: "b", label: "B", size: "huge" }, 'size must be "normal" or "large"'],
    [
      { type: "choice", id: "c", label: "C", options: ["only one"] },
      "options must be a list of 2 to 12 non-empty strings",
    ],
    [
      { type: "text", id: "t", label: "T", maxLength: 201 },
      "maxLength must be a whole number from 1 to 200",
    ],
    [{ type: "text", id: "t", label: "T", placeholder: 3 }, "placeholder must be a string"],
    [{ type: "label", id: "l", text: 3 }, "text must be a string"],
    [{ type: "list", id: "l", items: [1] }, "items must be a list of strings"],
    [{ type: "image", id: "i", src: "", alt: "x" }, "src must be a non-empty string"],
    [
      { type: "image", id: "i", src: "a.png", alt: "" },
      "alt must describe the image for screen readers",
    ],
    [
      { type: "timer", id: "t", seconds: -1 },
      "seconds must be a whole number of seconds, 0 or more",
    ],
  ])("checks the fields of each type: %j", (component, error) => {
    const errors = errorsOf(withComponent(component));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(new RegExp(`: ${error.replace(/[()]/g, "\\$&")}$`));
  });
});

describe("parseInputValue", () => {
  it.each([
    ["button", { pressed: true }],
    ["button", { pressed: false }],
    ["dpad", { direction: "left" }],
    ["dpad", { direction: null }],
    ["joystick", { x: -1, y: 0.25 }],
    ["choice", { index: 11 }],
    ["text", { text: "I have one!" }],
    ["touch", { points: [{ x: 0, y: 1 }] }],
    ["touch", { points: [] }],
    ["draw", { points: Array.from({ length: 64 }, () => ({ x: 0.5, y: 0.5 })) }],
    ["motion", { alpha: 360, beta: -180, gamma: 90 }],
  ] as const)("accepts a %s value %j", (type, value) => {
    expect(parseInputValue(type, value)).toEqual({ ok: true, value });
  });

  it.each([
    ["button", { pressed: "yes" }],
    ["button", { pressed: true, extra: 1 }],
    ["button", "pressed"],
    ["dpad", { direction: "up-left" }],
    ["joystick", { x: 1.5, y: 0 }],
    ["joystick", { x: Number.NaN, y: 0 }],
    ["choice", { index: 1.5 }],
    ["choice", { index: 12 }],
    ["text", { text: "x".repeat(201) }],
    ["draw", { points: [] }],
    ["touch", { points: [{ x: 2, y: 0 }] }],
    ["draw", { points: Array.from({ length: 65 }, () => ({ x: 0, y: 0 })) }],
    ["motion", { alpha: 0, beta: 0, gamma: 91 }],
    ["motion", { alpha: 0, beta: 0 }],
  ] as const)("refuses a %s value %j", (type, value) => {
    const result = parseInputValue(type, value);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.startsWith(`${type}: `)).toBe(true);
  });

  it("uses the component to check choices and text", () => {
    const floor = layout.components[1];
    const say = layout.components[7];
    expect(parseInputValue("choice", { index: 2 }, floor).ok).toBe(true);
    expect(parseInputValue("choice", { index: 3 }, floor)).toEqual({
      ok: false,
      error: "choice: expected { index } with a whole number from 0 to 2",
    });
    expect(parseInputValue("text", { text: "x".repeat(10) }, say).ok).toBe(true);
    expect(parseInputValue("text", { text: "x".repeat(11) }, say)).toEqual({
      ok: false,
      error: "text: expected { text } with at most 10 characters",
    });
  });

  it("keeps only the known fields of touch points", () => {
    expect(parseInputValue("touch", { points: [{ x: 0.1, y: 0.2 }] })).toEqual({
      ok: true,
      value: { points: [{ x: 0.1, y: 0.2 }] },
    });
  });
});

describe("checkInput", () => {
  it("accepts an input that matches the player's layout", () => {
    expect(checkInput(layout, "tank", { pressed: true })).toEqual({
      ok: true,
      value: { pressed: true },
    });
    expect(checkInput(layout, "floor", { index: 1 })).toEqual({ ok: true, value: { index: 1 } });
  });

  it("explains why an input is refused", () => {
    expect(checkInput(undefined, "tank", { pressed: true })).toEqual({
      ok: false,
      error: "the player has no controller",
    });
    expect(checkInput(layout, 3, {})).toEqual({ ok: false, error: "the input names no component" });
    expect(checkInput(layout, "nuke", { pressed: true })).toEqual({
      ok: false,
      error: 'no component "nuke" in the player\'s layout',
    });
    expect(checkInput(layout, "mana", { pressed: true })).toEqual({
      ok: false,
      error: '"mana" is a label: it sends nothing',
    });
    expect(checkInput(layout, "ready", { pressed: true })).toEqual({
      ok: false,
      error: '"ready" is disabled',
    });
    expect(checkInput(layout, "secret", { pressed: true })).toEqual({
      ok: false,
      error: '"secret" is hidden',
    });
    expect(checkInput(layout, "move", { pressed: true }).ok).toBe(false);
  });
});

describe("CONTROLLER_COMPONENT_TYPES", () => {
  it("only contains components of the layout schema", () => {
    for (const type of CONTROLLER_COMPONENT_TYPES) {
      expect(CONTROLLER_COMPONENTS).toContain(type);
    }
  });

  it("includes the text field and the choice of E6-03", () => {
    expect(CONTROLLER_COMPONENT_TYPES).toContain("text");
    expect(CONTROLLER_COMPONENT_TYPES).toContain("choice");
  });

  it("includes the touch zone and the drawing area of E6-04", () => {
    expect(CONTROLLER_COMPONENT_TYPES).toContain("touch");
    expect(CONTROLLER_COMPONENT_TYPES).toContain("draw");
  });
});

describe("parseFeedback", () => {
  it("turns a vibration into a list of steps", () => {
    expect(parseFeedback({ vibrate: 120 })).toEqual({ ok: true, feedback: { vibrate: [120] } });
    expect(parseFeedback({ vibrate: [80, 40, 80] })).toEqual({
      ok: true,
      feedback: { vibrate: [80, 40, 80] },
    });
  });

  it("refuses what a phone could not play, or should not", () => {
    const refused = [
      null,
      {},
      { vibrate: [] },
      { vibrate: [1.5] },
      { vibrate: [-10] },
      { vibrate: [2001] },
      { vibrate: Array.from({ length: 11 }, () => 10) },
      { vibrate: "long" },
    ];
    for (const value of refused) expect(parseFeedback(value).ok).toBe(false);
  });

  it("caps the whole pattern, and says which fields are not supported yet", () => {
    expect(parseFeedback({ vibrate: [2000, 0, 2000, 0, 2000] })).toEqual({
      ok: false,
      error: `vibrate lasts 6000 ms, more than ${MAX_VIBRATION_MS} ms`,
    });
    expect(parseFeedback({ vibrate: 100, sound: { id: "hit" } })).toEqual({
      ok: false,
      error: 'unknown field "sound": only "vibrate" is supported',
    });
  });
});

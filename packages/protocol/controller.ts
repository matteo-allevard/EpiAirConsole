// Controller layouts (what a phone shows) and player inputs (what a phone sends).
// See docs/adr/0005-sdk-architecture.md, section 5, and docs/game-dev/sdk-reference.md.

/** Every component a layout may contain. */
export const CONTROLLER_COMPONENTS = [
  "button",
  "dpad",
  "joystick",
  "choice",
  "text",
  "touch",
  "draw",
  "motion",
  "label",
  "list",
  "image",
  "timer",
] as const;

/** Components the player acts on. Each one sends inputs and needs an `id` and a `label`. */
export const INTERACTIVE_COMPONENTS = [
  "button",
  "dpad",
  "joystick",
  "choice",
  "text",
  "touch",
  "draw",
  "motion",
] as const;

export type ControllerComponent = (typeof CONTROLLER_COMPONENTS)[number];
export type InteractiveComponent = (typeof INTERACTIVE_COMPONENTS)[number];
export type DisplayComponent = Exclude<ControllerComponent, InteractiveComponent>;

/**
 * Components the phone draws today (`ControllerView` of `@byoc/ui`). The others are valid in a
 * layout, but the phone does not show them yet; they arrive with their own E6 stories.
 */
export const CONTROLLER_COMPONENT_TYPES = [
  "label",
  "button",
  "dpad",
  "joystick",
  "choice",
  "text",
  "touch",
  "draw",
] as const;
export type ControllerComponentType = (typeof CONTROLLER_COMPONENT_TYPES)[number];

export const DIRECTIONS = ["up", "down", "left", "right"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const ORIENTATIONS = ["portrait", "landscape"] as const;
export type LayoutOrientation = (typeof ORIENTATIONS)[number];

export const BUTTON_SIZES = ["normal", "large"] as const;
export type ButtonSize = (typeof BUTTON_SIZES)[number];

/** Analog controls (joystick, touch, sensors) send at most this many messages per second. */
export const MAX_ANALOG_RATE_HZ = 30;

/** Minimum size of a touch target on the phone, in CSS pixels (WCAG 2.2, subject). */
export const MIN_TOUCH_TARGET_PX = 44;

/** A layout has at most this many components. */
export const MAX_LAYOUT_COMPONENTS = 32;
/** Longest text a `text` component accepts; its `maxLength` may only lower it. */
export const MAX_TEXT_LENGTH = 200;
/** Most points in one `touch` or `draw` input. */
export const MAX_POINTS_PER_INPUT = 64;
/** Most options of a `choice` component. */
export const MAX_CHOICE_OPTIONS = 12;
const MAX_ID_LENGTH = 64;

interface ComponentBase {
  /** Unique in the layout. Inputs name the component by this id. */
  id: string;
  /** Greyed out: shown, but the server refuses its inputs. */
  disabled?: boolean;
  /** Not shown, and the server refuses its inputs. */
  hidden?: boolean;
}

interface InteractiveBase extends ComponentBase {
  /** Read by screen readers, and shown when the component has no visible text. */
  label: string;
}

export interface ButtonComponent extends InteractiveBase {
  type: "button";
  /** A short symbol shown on the button instead of the label, such as "▲". */
  icon?: string;
  /** "large" fills the available width; use it for the main action. */
  size?: ButtonSize;
}
export interface DpadComponent extends InteractiveBase {
  type: "dpad";
}
export interface JoystickComponent extends InteractiveBase {
  type: "joystick";
}
export interface ChoiceComponent extends InteractiveBase {
  type: "choice";
  options: string[];
}
export interface TextComponent extends InteractiveBase {
  type: "text";
  /** At most `MAX_TEXT_LENGTH`, which is also the default. */
  maxLength?: number;
  placeholder?: string;
}
export interface TouchComponent extends InteractiveBase {
  type: "touch";
}
export interface DrawComponent extends InteractiveBase {
  type: "draw";
}
export interface MotionComponent extends InteractiveBase {
  type: "motion";
}
export interface LabelComponent extends ComponentBase {
  type: "label";
  text: string;
}
export interface ListComponent extends ComponentBase {
  type: "list";
  items: string[];
}
export interface ImageComponent extends ComponentBase {
  type: "image";
  /** Relative to the game's folder, like the manifest's paths. */
  src: string;
  /** Read by screen readers. */
  alt: string;
}
export interface TimerComponent extends ComponentBase {
  type: "timer";
  /** Seconds left when the layout is shown. */
  seconds: number;
}

export type LayoutComponent =
  | ButtonComponent
  | DpadComponent
  | JoystickComponent
  | ChoiceComponent
  | TextComponent
  | TouchComponent
  | DrawComponent
  | MotionComponent
  | LabelComponent
  | ListComponent
  | ImageComponent
  | TimerComponent;

/** What one phone shows. The game sends it with `setController`. */
export interface ControllerLayout {
  /** Name of the layout, such as "preparation". */
  id: string;
  /** Orientation the layout is designed for. The phone tries to lock it, or asks to rotate. */
  orientation?: LayoutOrientation;
  components: LayoutComponent[];
}

export interface Point {
  x: number;
  y: number;
}

/** What each interactive component sends (ADR 0005 §5). */
export interface InputValues {
  /** `true` when pressed, `false` when released. */
  button: { pressed: boolean };
  /** `null` when released. */
  dpad: { direction: Direction | null };
  /** From -1 to 1. `y` is -1 at the top. */
  joystick: { x: number; y: number };
  /** Index in the component's `options`. */
  choice: { index: number };
  text: { text: string };
  /** One point per finger on the zone, from 0 to 1 from the top left corner; `[]` when lifted. */
  touch: { points: Point[] };
  /** Part of a stroke, from 0 to 1 from the top left corner. Draw each message as a line. */
  draw: { points: Point[] };
  /** Phone orientation in degrees, like the browser's `deviceorientation` event. */
  motion: { alpha: number; beta: number; gamma: number };
}

export type InputValue = InputValues[InteractiveComponent];
/** Same as `InputValue`: the name the phone and `@byoc/ui` use. */
export type ControllerInputValue = InputValue;
export type ButtonValue = InputValues["button"];
export type DpadValue = InputValues["dpad"];
export type JoystickValue = InputValues["joystick"];
export type ChoiceValue = InputValues["choice"];
export type TextValue = InputValues["text"];
export type TouchValue = InputValues["touch"];
export type DrawValue = InputValues["draw"];

/** One action of one player, as the game receives it. */
export interface PlayerInput {
  playerId: string;
  /** The `id` of the component in the player's layout. */
  component: string;
  value: InputValue;
}

/**
 * What a game asks one phone to do besides showing a layout (ADR 0005 §6, E7-06): only a
 * vibration for now. Like a layout, it reaches the targeted phones only.
 */
export interface Feedback {
  /**
   * Vibration pattern in milliseconds: vibrate, pause, vibrate… A single number vibrates once.
   * Phones that cannot vibrate (iPhone) flash the edge of the screen instead.
   */
  vibrate: number | number[];
}

/** A pattern has at most this many steps (vibrations and pauses). */
export const MAX_VIBRATION_STEPS = 10;
/** Longest step, and longest whole pattern, in milliseconds. */
export const MAX_VIBRATION_STEP_MS = 2000;
export const MAX_VIBRATION_MS = 5000;

export type FeedbackResult =
  | { ok: true; feedback: { vibrate: number[] } }
  | { ok: false; error: string };

export type LayoutResult = { ok: true; layout: ControllerLayout } | { ok: false; errors: string[] };
export type InputResult = { ok: true; value: InputValue } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInteractive(type: ControllerComponent): type is InteractiveComponent {
  return (INTERACTIVE_COMPONENTS as readonly string[]).includes(type);
}

function isNonEmptyString(value: unknown, maxLength = Infinity): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= maxLength;
}

function isStringList(value: unknown, min: number, max: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= min &&
    value.length <= max &&
    value.every((item) => isNonEmptyString(item))
  );
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

const COMMON_FIELDS = ["type", "id", "disabled", "hidden"];
const INTERACTIVE_FIELDS = [...COMMON_FIELDS, "label"];

/** Fields each type accepts, and the check of its own fields. */
const COMPONENT_RULES: Record<
  ControllerComponent,
  { fields: string[]; check?: (component: Record<string, unknown>) => string | null }
> = {
  button: {
    fields: [...INTERACTIVE_FIELDS, "icon", "size"],
    check: (c) => {
      if (c.icon !== undefined && !isNonEmptyString(c.icon, 8))
        return "icon must be a short string";
      return c.size === undefined || BUTTON_SIZES.includes(c.size as ButtonSize)
        ? null
        : `size must be ${BUTTON_SIZES.map((size) => `"${size}"`).join(" or ")}`;
    },
  },
  dpad: { fields: INTERACTIVE_FIELDS },
  joystick: { fields: INTERACTIVE_FIELDS },
  choice: {
    fields: [...INTERACTIVE_FIELDS, "options"],
    check: (c) =>
      isStringList(c.options, 2, MAX_CHOICE_OPTIONS)
        ? null
        : `options must be a list of 2 to ${MAX_CHOICE_OPTIONS} non-empty strings`,
  },
  text: {
    fields: [...INTERACTIVE_FIELDS, "maxLength", "placeholder"],
    check: (c) => {
      if (
        c.maxLength !== undefined &&
        !(Number.isInteger(c.maxLength) && inRange(c.maxLength, 1, MAX_TEXT_LENGTH))
      ) {
        return `maxLength must be a whole number from 1 to ${MAX_TEXT_LENGTH}`;
      }
      if (c.placeholder !== undefined && typeof c.placeholder !== "string") {
        return "placeholder must be a string";
      }
      return null;
    },
  },
  touch: { fields: INTERACTIVE_FIELDS },
  draw: { fields: INTERACTIVE_FIELDS },
  motion: { fields: INTERACTIVE_FIELDS },
  label: {
    fields: [...COMMON_FIELDS, "text"],
    check: (c) => (typeof c.text === "string" ? null : "text must be a string"),
  },
  list: {
    fields: [...COMMON_FIELDS, "items"],
    check: (c) =>
      Array.isArray(c.items) && c.items.every((item) => typeof item === "string")
        ? null
        : "items must be a list of strings",
  },
  image: {
    fields: [...COMMON_FIELDS, "src", "alt"],
    check: (c) => {
      if (!isNonEmptyString(c.src)) return "src must be a non-empty string";
      return isNonEmptyString(c.alt) ? null : "alt must describe the image for screen readers";
    },
  },
  timer: {
    fields: [...COMMON_FIELDS, "seconds"],
    check: (c) =>
      Number.isInteger(c.seconds) && inRange(c.seconds, 0, 24 * 60 * 60)
        ? null
        : "seconds must be a whole number of seconds, 0 or more",
  },
};

function checkComponent(component: unknown, ids: Set<string>): string[] {
  if (!isRecord(component)) return ["is not an object"];
  const type = component.type;
  if (typeof type !== "string" || !(type in COMPONENT_RULES)) {
    return [
      `unknown type ${JSON.stringify(type)}, expected one of ${CONTROLLER_COMPONENTS.join(", ")}`,
    ];
  }
  const rules = COMPONENT_RULES[type as ControllerComponent];
  const errors: string[] = [];

  for (const field of Object.keys(component)) {
    if (!rules.fields.includes(field)) errors.push(`unknown field "${field}" for a ${type}`);
  }

  // Every component has an id, so that a later update can name it (a label's text, for example).
  const { id } = component;
  if (!isNonEmptyString(id, MAX_ID_LENGTH)) {
    errors.push(`id must be a non-empty string of at most ${MAX_ID_LENGTH} characters`);
  } else if (ids.has(id)) {
    errors.push(`id "${id}" is used twice`);
  } else {
    ids.add(id);
  }
  if (isInteractive(type as ControllerComponent) && !isNonEmptyString(component.label)) {
    errors.push("label must be a non-empty string, read by screen readers");
  }
  for (const flag of ["disabled", "hidden"] as const) {
    if (component[flag] !== undefined && typeof component[flag] !== "boolean") {
      errors.push(`${flag} must be true or false`);
    }
  }

  const problem = rules.check?.(component);
  if (problem) errors.push(problem);
  return errors;
}

/**
 * Checks a controller layout. Returns every problem at once, each one prefixed with the
 * component it is about, such as `components[2] (button "fire"): label must be …`.
 */
export function parseLayout(value: unknown): LayoutResult {
  if (!isRecord(value)) return { ok: false, errors: ["the layout must be an object"] };
  const errors: string[] = [];

  for (const field of Object.keys(value)) {
    if (!["id", "orientation", "components"].includes(field)) {
      errors.push(`unknown field "${field}"`);
    }
  }
  if (!isNonEmptyString(value.id, MAX_ID_LENGTH)) {
    errors.push(`id must be a non-empty string of at most ${MAX_ID_LENGTH} characters`);
  }
  if (
    value.orientation !== undefined &&
    !ORIENTATIONS.includes(value.orientation as LayoutOrientation)
  ) {
    errors.push(`orientation must be ${ORIENTATIONS.map((o) => `"${o}"`).join(" or ")}`);
  }

  const { components } = value;
  if (!Array.isArray(components)) {
    errors.push("components must be a list");
  } else if (components.length > MAX_LAYOUT_COMPONENTS) {
    errors.push(`components must have at most ${MAX_LAYOUT_COMPONENTS} items`);
  } else {
    const ids = new Set<string>();
    components.forEach((component: unknown, index) => {
      const name = isRecord(component)
        ? ` (${String(component.type)}${typeof component.id === "string" ? ` "${component.id}"` : ""})`
        : "";
      for (const error of checkComponent(component, ids)) {
        errors.push(`components[${index}]${name}: ${error}`);
      }
    });
  }

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, layout: value as unknown as ControllerLayout };
}

function hasOnly(value: Record<string, unknown>, fields: string[]): boolean {
  return Object.keys(value).every((field) => fields.includes(field));
}

/** Checks what a phone sent for a component of the given type, and keeps only the known fields. */
export function parseInputValue(
  type: InteractiveComponent,
  value: unknown,
  component?: LayoutComponent
): InputResult {
  const fail = (error: string): InputResult => ({ ok: false, error: `${type}: ${error}` });
  if (!isRecord(value)) return fail("the value must be an object");

  switch (type) {
    case "button":
      if (!hasOnly(value, ["pressed"]) || typeof value.pressed !== "boolean") {
        return fail("expected { pressed: true or false }");
      }
      return { ok: true, value: { pressed: value.pressed } };

    case "dpad": {
      const { direction } = value;
      if (
        !hasOnly(value, ["direction"]) ||
        !(direction === null || DIRECTIONS.includes(direction as Direction))
      ) {
        return fail(`expected { direction: ${DIRECTIONS.join(", ")} or null }`);
      }
      return { ok: true, value: { direction: direction as Direction | null } };
    }

    case "joystick":
      if (!hasOnly(value, ["x", "y"]) || !inRange(value.x, -1, 1) || !inRange(value.y, -1, 1)) {
        return fail("expected { x, y } with numbers from -1 to 1");
      }
      return { ok: true, value: { x: value.x, y: value.y } };

    case "choice": {
      const count = component?.type === "choice" ? component.options.length : MAX_CHOICE_OPTIONS;
      if (
        !hasOnly(value, ["index"]) ||
        !Number.isInteger(value.index) ||
        !inRange(value.index, 0, count - 1)
      ) {
        return fail(`expected { index } with a whole number from 0 to ${count - 1}`);
      }
      return { ok: true, value: { index: value.index as number } };
    }

    case "text": {
      const max =
        component?.type === "text" ? (component.maxLength ?? MAX_TEXT_LENGTH) : MAX_TEXT_LENGTH;
      if (!hasOnly(value, ["text"]) || typeof value.text !== "string" || value.text.length > max) {
        return fail(`expected { text } with at most ${max} characters`);
      }
      return { ok: true, value: { text: value.text } };
    }

    case "touch":
    case "draw": {
      const { points } = value;
      // A touch zone sends no point when the last finger is lifted; a stroke has at least one.
      const min = type === "touch" ? 0 : 1;
      if (
        !hasOnly(value, ["points"]) ||
        !Array.isArray(points) ||
        points.length < min ||
        points.length > MAX_POINTS_PER_INPUT ||
        !points.every(
          (p) => isRecord(p) && hasOnly(p, ["x", "y"]) && inRange(p.x, 0, 1) && inRange(p.y, 0, 1)
        )
      ) {
        return fail(
          `expected { points } with ${min} to ${MAX_POINTS_PER_INPUT} points { x, y } from 0 to 1`
        );
      }
      return { ok: true, value: { points: (points as Point[]).map(({ x, y }) => ({ x, y })) } };
    }

    case "motion":
      if (
        !hasOnly(value, ["alpha", "beta", "gamma"]) ||
        !inRange(value.alpha, 0, 360) ||
        !inRange(value.beta, -180, 180) ||
        !inRange(value.gamma, -90, 90)
      ) {
        return fail("expected { alpha: 0 to 360, beta: -180 to 180, gamma: -90 to 90 }");
      }
      return { ok: true, value: { alpha: value.alpha, beta: value.beta, gamma: value.gamma } };
  }
}

/**
 * Checks an input against the layout the player currently has (ADR 0005 §1): the component
 * exists, is interactive, is neither disabled nor hidden, and the value matches its type.
 */
export function checkInput(
  layout: ControllerLayout | undefined,
  componentId: unknown,
  value: unknown
): InputResult {
  if (!layout) return { ok: false, error: "the player has no controller" };
  if (typeof componentId !== "string") return { ok: false, error: "the input names no component" };
  const component = layout.components.find((candidate) => candidate.id === componentId);
  if (!component)
    return { ok: false, error: `no component "${componentId}" in the player's layout` };
  if (!isInteractive(component.type)) {
    return { ok: false, error: `"${componentId}" is a ${component.type}: it sends nothing` };
  }
  if (component.disabled || component.hidden) {
    return {
      ok: false,
      error: `"${componentId}" is ${component.disabled ? "disabled" : "hidden"}`,
    };
  }
  return parseInputValue(component.type, value, component);
}

/** Checks a feedback sent by a game, and gives its vibration as a list of steps. */
export function parseFeedback(value: unknown): FeedbackResult {
  if (!isRecord(value)) return { ok: false, error: "the feedback must be an object" };
  const unknown = Object.keys(value).filter((field) => field !== "vibrate");
  if (unknown.length > 0) {
    return { ok: false, error: `unknown field "${unknown[0]}": only "vibrate" is supported` };
  }
  const steps = typeof value.vibrate === "number" ? [value.vibrate] : value.vibrate;
  if (
    !Array.isArray(steps) ||
    steps.length === 0 ||
    steps.length > MAX_VIBRATION_STEPS ||
    !steps.every((step) => Number.isInteger(step) && inRange(step, 0, MAX_VIBRATION_STEP_MS))
  ) {
    return {
      ok: false,
      error:
        `vibrate must be a whole number of milliseconds from 0 to ${MAX_VIBRATION_STEP_MS}, ` +
        `or a list of 1 to ${MAX_VIBRATION_STEPS} of them`,
    };
  }
  const total = (steps as number[]).reduce((sum, step) => sum + step, 0);
  if (total > MAX_VIBRATION_MS) {
    return { ok: false, error: `vibrate lasts ${total} ms, more than ${MAX_VIBRATION_MS} ms` };
  }
  return { ok: true, feedback: { vibrate: [...(steps as number[])] } };
}

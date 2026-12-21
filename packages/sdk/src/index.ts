// Public API of @byoc/sdk. Everything a game may use is exported here, and nothing else.
export { connect, DEFAULT_CONNECT_TIMEOUT_MS } from "./game";
export type {
  ConnectOptions,
  ControllerTarget,
  ErrorSource,
  Game,
  GameEnd,
  GameEvents,
  GameState,
  Player,
} from "./game";
export { createWindowBridge } from "./bridge";
export type { Bridge, BridgeWindow } from "./bridge";
export { SDK_VERSION } from "./version";
export type {
  ConsoleToGameMessage,
  GameToConsoleMessage,
  Scores,
  // Per-player feedback (E7-06bis).
  FeedbackSpec,
  QteFeedback,
  SoundSpec,
  Waveform,
  // Controller layouts and inputs (ADR 0005 §5).
  ButtonComponent,
  ChoiceComponent,
  ControllerLayout,
  Direction,
  DpadComponent,
  DrawComponent,
  ImageComponent,
  InputValue,
  InputValues,
  JoystickComponent,
  LabelComponent,
  LayoutComponent,
  ListComponent,
  MotionComponent,
  PlayerInput,
  Point,
  TextComponent,
  TimerComponent,
  TouchComponent,
} from "@byoc/protocol";

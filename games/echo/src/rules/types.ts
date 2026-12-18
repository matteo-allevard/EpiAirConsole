export type Role = "prey" | "predator";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Entity {
  id: string;
  role: Role;
  position: Vec2;
  velocity: Vec2;
  lives: number;
  alive: boolean;
  currentGamma: number;
}

export interface Objective {
  id: string;
  position: Vec2;
  radius: number;
  targetAngle: number;
  completed: boolean;
  occupantId: string | null;
  occupantSince: number | null;
  progressMs: number;
}

export interface PingMark {
  x: number;
  y: number;
  ageMs: number;
}

export interface Sound {
  id: string;
  pan: number;
  volume: number;
  pitchShift?: number;
  delayMs?: number;
}

export interface Haptic {
  pattern: number[];
}

export interface Feedback {
  playerId: string;
  sound?: Sound;
  haptic?: Haptic;
}

export interface QteState {
  playerId: string;
  objectiveId: string;
  hotness: number;
  progress: number;
}

export interface GameState {
  phase: "playing" | "ended";
  elapsedMs: number;
  roundDurationMs: number;
  entities: Record<string, Entity>;
  objectives: Objective[];
  pings: PingMark[];
  feedback: Feedback[];
  winner: Role | "draw" | null;
  cooldowns: Record<string, { lunge: number; whisper: number }>;
  qte: QteState[];
}

export interface Input {
  kind: "move" | "ping" | "lunge" | "whisper" | "tilt";
  playerId: string;
  value: { dx?: number; dy?: number; gamma?: number };
}

export interface GameConfig {
  arenaRadius: number;
  preySpeed: number;
  predatorSpeed: number;
  lungeRange: number;
  lungeCooldownMs: number;
  whisperCooldownMs: number;
  preyLives: number;
  predatorLives: number;
  objectiveCount: number;
  objectiveRadius: number;
  qteHoldMs: number;
  qteHotDeg: number;
  qteColdDeg: number;
  alarmAfterMs: number;
  alarmIntervalMs: number;
  pingMaxWall: number;
  pingMaxObjective: number;
  pingMaxPrey: number;
  pingMaxPredator: number;
  pingBroadcastRadius: number;
  pingLifetimeMs: number;
  growlRadius: number;
  growlMinVolume: number;
  hapticRadius: number;
  roundDurationMs: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  arenaRadius: 50,
  preySpeed: 14,
  predatorSpeed: 10,
  lungeRange: 7,
  lungeCooldownMs: 3000,
  whisperCooldownMs: 8000,
  preyLives: 1,
  predatorLives: 3,
  objectiveCount: 3,
  objectiveRadius: 6,
  qteHoldMs: 5000,
  qteHotDeg: 5,
  qteColdDeg: 30,
  alarmAfterMs: 10000,
  alarmIntervalMs: 500,
  pingMaxWall: 45,
  pingMaxObjective: 70,
  pingMaxPrey: 60,
  pingMaxPredator: 80,
  pingBroadcastRadius: 100,
  pingLifetimeMs: 1500,
  growlRadius: 10,
  growlMinVolume: 0.3,
  hapticRadius: 4,
  roundDurationMs: 120_000,
};

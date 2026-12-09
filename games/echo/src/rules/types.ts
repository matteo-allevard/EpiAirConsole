/**
 * ECHO: The Food Chain — pure rules types.
 * No DOM, no SDK, no network. Testable with Vitest only.
 */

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
  currentGamma?: number; // prey only, degrees -90..90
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

export interface GameConfig {
  arenaRadius: number;
  preySpeed: number;
  predatorSpeed: number;
  lungeRange: number;
  lungeCooldownMs: number;
  whisperCooldownMs: number;
  objectiveRadius: number;
  objectiveCount: number;
  qteHoldMs: number;
  qteToleranceDeg: number;
  qteColdDeg: number;
  alarmAfterMs: number;
  roundDurationMs: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  arenaRadius: 50,
  preySpeed: 15,
  predatorSpeed: 9,
  lungeRange: 7,
  lungeCooldownMs: 3000,
  whisperCooldownMs: 8000,
  objectiveRadius: 6,
  objectiveCount: 3,
  qteHoldMs: 4000,
  qteToleranceDeg: 5,
  qteColdDeg: 30,
  alarmAfterMs: 10000,
  roundDurationMs: 120_000,
};

export interface Input {
  kind: "move" | "ping" | "lunge" | "whisper" | "tilt";
  playerId: string;
  value: { dx?: number; dy?: number; gamma?: number };
  at: number;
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

export type GamePhase = "waiting" | "playing" | "ended";

export interface GameState {
  phase: GamePhase;
  elapsedMs: number;
  entities: Record<string, Entity>;
  objectives: Objective[];
  feedback: Feedback[];
  winner: Role | "draw" | null;
  cooldowns: Record<string, { lunge: number; whisper: number }>;
}

export interface PingResult {
  from: string;
  kind: "wall" | "objective" | "prey" | "predator";
  targetId?: string;
  distance: number;
  pan: number;
  pitchShift: number;
  delayMs: number;
}

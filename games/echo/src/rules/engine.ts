/**
 * ECHO: The Food Chain — pure game rules.
 * No DOM, no SDK, no network. Deterministic when a seeded RNG is injected.
 */
import {
  DEFAULT_CONFIG,
  type GameConfig,
  type GameState,
  type Entity,
  type Objective,
  type Input,
  type Feedback,
  type PingResult,
  type Vec2,
} from "./types";

const WALL_PING_MAX = 45;
const OBJECTIVE_PING_MAX = 70;
const ENTITY_PING_MAX = 80;
const ALARM_INTERVAL_MS = 500;

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function panFor(from: Vec2, to: Vec2): number {
  const d = dist(from, to);
  if (d < 0.01) return 0;
  return Math.max(-1, Math.min(1, (to.x - from.x) / d));
}

function pitchShiftFor(from: Vec2, to: Vec2): number {
  const d = dist(from, to);
  if (d < 0.01) return 0;
  return -((to.y - from.y) / d) * 0.25;
}

function delayFor(from: Vec2, to: Vec2): number {
  return Math.round(dist(from, to) / 0.34);
}

export class EchoEngine {
  private state: GameState;
  private config: GameConfig;
  private rng: () => number;
  private pendingInputs: Input[] = [];
  private lastAlarmAt = new Map<string, number>();

  constructor(
    playerIds: string[],
    config: GameConfig = DEFAULT_CONFIG,
    rng: () => number = Math.random
  ) {
    if (playerIds.length < 2 || playerIds.length > 5) {
      throw new Error("ECHO requires 2 to 5 players");
    }
    this.config = config;
    this.rng = rng;
    this.state = this.createInitialState(playerIds);
  }

  getState(): GameState {
    return this.state;
  }

  pushInput(input: Input): void {
    this.pendingInputs.push(input);
  }

  drainFeedback(): Feedback[] {
    const fb = this.state.feedback;
    this.state.feedback = [];
    return fb;
  }

  tick(dtMs: number): GameState {
    if (this.state.phase !== "playing") return this.state;

    this.state.elapsedMs += dtMs;

    for (const input of this.pendingInputs) this.handleInput(input);
    this.pendingInputs = [];

    this.updateMovement(dtMs);
    this.updateCooldowns(dtMs);
    this.updateObjectives(dtMs);
    this.updateAlarms();
    this.checkEndConditions();

    return this.state;
  }

  private createInitialState(playerIds: string[]): GameState {
    const shuffled = [...playerIds].sort(() => this.rng() - 0.5);
    const predatorId = shuffled[0];
    const preyIds = shuffled.slice(1);

    const entities: Record<string, Entity> = {};
    entities[predatorId] = {
      id: predatorId,
      role: "predator",
      position: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      lives: 3,
      alive: true,
    };

    for (const pid of preyIds) {
      const angle = this.rng() * 2 * Math.PI;
      const r = 10 + this.rng() * (this.config.arenaRadius - 20);
      entities[pid] = {
        id: pid,
        role: "prey",
        position: { x: Math.cos(angle) * r, y: Math.sin(angle) * r },
        velocity: { x: 0, y: 0 },
        lives: 1,
        alive: true,
        currentGamma: 0,
      };
    }

    const objectives: Objective[] = [];
    for (let i = 0; i < this.config.objectiveCount; i++) {
      const angle = this.rng() * 2 * Math.PI;
      const r = 18 + this.rng() * (this.config.arenaRadius - 36);
      objectives.push({
        id: `obj-${i}`,
        position: { x: Math.cos(angle) * r, y: Math.sin(angle) * r },
        radius: this.config.objectiveRadius,
        targetAngle: this.rng() * 120 - 60,
        completed: false,
        occupantId: null,
        occupantSince: null,
        progressMs: 0,
      });
    }

    const cooldowns: Record<string, { lunge: number; whisper: number }> = {};
    for (const pid of playerIds) cooldowns[pid] = { lunge: 0, whisper: 0 };

    return {
      phase: "playing",
      elapsedMs: 0,
      entities,
      objectives,
      feedback: [],
      winner: null,
      cooldowns,
    };
  }

  private handleInput(input: Input): void {
    const entity = this.state.entities[input.playerId];
    if (!entity || !entity.alive) return;

    switch (input.kind) {
      case "move":
        this.handleMove(entity, input);
        break;
      case "ping":
        this.handlePing(entity);
        break;
      case "lunge":
        this.handleLunge(entity);
        break;
      case "whisper":
        this.handleWhisper(entity);
        break;
      case "tilt":
        if (entity.role === "prey") entity.currentGamma = input.value.gamma ?? 0;
        break;
    }
  }

  private handleMove(entity: Entity, input: Input): void {
    const dx = input.value.dx ?? 0;
    const dy = input.value.dy ?? 0;
    const n = Math.hypot(dx, dy);
    if (n > 1) {
      entity.velocity.x = dx / n;
      entity.velocity.y = dy / n;
    } else {
      entity.velocity.x = dx;
      entity.velocity.y = dy;
    }
  }

  private handlePing(entity: Entity): void {
    const result = this.computePing(entity);
    if (result) {
      const soundId =
        result.kind === "wall"
          ? "echo_wall"
          : result.kind === "objective"
            ? "echo_objective"
            : result.kind === "prey"
              ? "echo_prey"
              : "echo_predator";

      this.state.feedback.push({
        playerId: entity.id,
        sound: {
          id: soundId,
          pan: result.pan,
          volume: 0.8,
          pitchShift: result.pitchShift,
          delayMs: result.delayMs,
        },
      });
    }
    this.broadcastPing(entity);
  }

  private computePing(entity: Entity): PingResult | null {
    type Cand = { kind: PingResult["kind"]; targetId?: string; distance: number; to: Vec2 };
    const cands: Cand[] = [];

    const centerDist = Math.hypot(entity.position.x, entity.position.y);
    const wallDist = this.config.arenaRadius - centerDist;
    if (wallDist > 0 && wallDist < WALL_PING_MAX) {
      const nx = centerDist > 0.01 ? entity.position.x / centerDist : 1;
      const ny = centerDist > 0.01 ? entity.position.y / centerDist : 0;
      cands.push({
        kind: "wall",
        distance: wallDist,
        to: { x: entity.position.x + nx * wallDist, y: entity.position.y + ny * wallDist },
      });
    }

    for (const obj of this.state.objectives) {
      if (obj.completed) continue;
      const d = dist(entity.position, obj.position);
      if (d < OBJECTIVE_PING_MAX)
        cands.push({ kind: "objective", targetId: obj.id, distance: d, to: obj.position });
    }

    for (const other of Object.values(this.state.entities)) {
      if (other.id === entity.id || !other.alive) continue;
      const d = dist(entity.position, other.position);
      if (d < ENTITY_PING_MAX)
        cands.push({
          kind: other.role === "predator" ? "predator" : "prey",
          targetId: other.id,
          distance: d,
          to: other.position,
        });
    }

    if (cands.length === 0) return null;
    cands.sort((a, b) => a.distance - b.distance);
    const nearest = cands[0];

    return {
      from: entity.id,
      kind: nearest.kind,
      targetId: nearest.targetId,
      distance: nearest.distance,
      pan: panFor(entity.position, nearest.to),
      pitchShift: pitchShiftFor(entity.position, nearest.to),
      delayMs: delayFor(entity.position, nearest.to),
    };
  }

  private broadcastPing(pinger: Entity): void {
    const soundId = pinger.role === "predator" ? "growl" : "ping";
    for (const other of Object.values(this.state.entities)) {
      if (other.id === pinger.id || !other.alive) continue;
      const d = dist(other.position, pinger.position);
      if (d > 100) continue;
      this.state.feedback.push({
        playerId: other.id,
        sound: {
          id: soundId,
          pan: panFor(other.position, pinger.position),
          volume: Math.max(0.2, 1 - d / 100),
        },
      });
    }
  }

  private handleLunge(predator: Entity): void {
    if (predator.role !== "predator") return;
    const cd = this.state.cooldowns[predator.id];
    if (!cd || cd.lunge > 0) return;
    cd.lunge = this.config.lungeCooldownMs;

    let hit = false;
    for (const prey of Object.values(this.state.entities)) {
      if (prey.role !== "prey" || !prey.alive) continue;
      if (dist(predator.position, prey.position) < this.config.lungeRange) {
        prey.lives -= 1;
        if (prey.lives <= 0) prey.alive = false;
        hit = true;
        this.state.feedback.push({
          playerId: prey.id,
          sound: { id: "damage", pan: 0, volume: 1 },
          haptic: { pattern: [500] },
        });
      }
    }

    this.state.feedback.push({
      playerId: predator.id,
      haptic: { pattern: hit ? [200, 50, 400] : [40] },
    });
  }

  private handleWhisper(predator: Entity): void {
    if (predator.role !== "predator") return;
    const cd = this.state.cooldowns[predator.id];
    if (!cd || cd.whisper > 0) return;
    cd.whisper = this.config.whisperCooldownMs;

    const pan = this.rng() * 2 - 1;
    for (const prey of Object.values(this.state.entities)) {
      if (prey.role !== "prey" || !prey.alive) continue;
      this.state.feedback.push({
        playerId: prey.id,
        sound: { id: "whisper", pan, volume: 0.7 },
      });
    }
  }

  private updateMovement(dtMs: number): void {
    const dt = dtMs / 1000;
    for (const e of Object.values(this.state.entities)) {
      if (!e.alive) continue;
      const speed = e.role === "prey" ? this.config.preySpeed : this.config.predatorSpeed;
      e.position.x += e.velocity.x * speed * dt;
      e.position.y += e.velocity.y * speed * dt;

      const d = Math.hypot(e.position.x, e.position.y);
      if (d > this.config.arenaRadius - 1) {
        const k = (this.config.arenaRadius - 1) / d;
        e.position.x *= k;
        e.position.y *= k;
      }
    }
  }

  private updateCooldowns(dtMs: number): void {
    for (const cd of Object.values(this.state.cooldowns)) {
      if (cd.lunge > 0) cd.lunge = Math.max(0, cd.lunge - dtMs);
      if (cd.whisper > 0) cd.whisper = Math.max(0, cd.whisper - dtMs);
    }
  }

  private updateObjectives(dtMs: number): void {
    for (const obj of this.state.objectives) {
      if (obj.completed) continue;

      const occupant = this.findOccupant(obj);
      if (!occupant) {
        obj.occupantId = null;
        obj.occupantSince = null;
        obj.progressMs = 0;
        continue;
      }

      if (obj.occupantId !== occupant.id) {
        obj.occupantId = occupant.id;
        obj.occupantSince = this.state.elapsedMs;
        obj.progressMs = 0;
      }

      const diff = Math.abs((occupant.currentGamma ?? 0) - obj.targetAngle);
      if (diff < this.config.qteToleranceDeg) {
        obj.progressMs += dtMs;
      }

      if (obj.progressMs >= this.config.qteHoldMs) {
        obj.completed = true;
        obj.occupantId = null;
        obj.occupantSince = null;
        for (const e of Object.values(this.state.entities)) {
          if (e.role === "prey" && e.alive) {
            this.state.feedback.push({
              playerId: e.id,
              sound: { id: "echo_objective", pan: 0, volume: 1 },
            });
          }
        }
      }
    }
  }

  private findOccupant(obj: Objective): Entity | null {
    for (const e of Object.values(this.state.entities)) {
      if (e.role !== "prey" || !e.alive) continue;
      if (dist(e.position, obj.position) <= obj.radius) return e;
    }
    return null;
  }

  private updateAlarms(): void {
    for (const obj of this.state.objectives) {
      if (obj.completed || !obj.occupantId || obj.occupantSince === null) continue;
      if (this.state.elapsedMs - obj.occupantSince < this.config.alarmAfterMs) continue;

      const last = this.lastAlarmAt.get(obj.id) ?? 0;
      if (this.state.elapsedMs - last < ALARM_INTERVAL_MS) continue;
      this.lastAlarmAt.set(obj.id, this.state.elapsedMs);

      const predator = Object.values(this.state.entities).find(
        (e) => e.role === "predator" && e.alive
      );
      const occupant = this.state.entities[obj.occupantId];
      if (!predator || !occupant) continue;

      this.state.feedback.push({
        playerId: predator.id,
        sound: {
          id: "alarm",
          pan: panFor(predator.position, occupant.position),
          volume: 0.7,
        },
      });
    }
  }

  private checkEndConditions(): void {
    if (this.state.objectives.every((o) => o.completed)) {
      this.state.phase = "ended";
      this.state.winner = "prey";
      return;
    }

    const preys = Object.values(this.state.entities).filter((e) => e.role === "prey");
    if (preys.every((p) => !p.alive)) {
      this.state.phase = "ended";
      this.state.winner = "predator";
      return;
    }

    if (this.state.elapsedMs >= this.config.roundDurationMs) {
      this.state.phase = "ended";
      this.state.winner = "draw";
    }
  }
}

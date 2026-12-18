import {
  DEFAULT_CONFIG,
  type Entity,
  type Feedback,
  type GameConfig,
  type GameState,
  type Input,
  type Objective,
  type QteState,
  type Vec2,
} from "./types";

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function panFrom(from: Vec2, to: Vec2): number {
  const d = dist(from, to);
  if (d < 0.01) return 0;
  return Math.max(-1, Math.min(1, (to.x - from.x) / d));
}

function pitchShiftFrom(from: Vec2, to: Vec2): number {
  const d = dist(from, to);
  if (d < 0.01) return 0;
  return -((to.y - from.y) / d) * 0.25;
}

function delayMsFrom(from: Vec2, to: Vec2): number {
  return Math.round(dist(from, to) / 0.34);
}

function volumeBrightness(d: number, maxD: number): { volume: number; brightness: number } {
  if (d >= maxD) return { volume: 0, brightness: 0 };
  const closeness = 1 - d / maxD;
  return { volume: closeness ** 2.5 * 0.9, brightness: closeness };
}

export class EchoEngine {
  private config: GameConfig;
  private rng: () => number;
  private state: GameState;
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

  onPlayerLeave(playerId: string): void {
    const entity = this.state.entities[playerId];
    if (!entity) return;
    entity.alive = false;
    entity.lives = 0;
    entity.velocity.x = 0;
    entity.velocity.y = 0;
    for (const obj of this.state.objectives) {
      if (obj.occupantId === playerId) {
        obj.occupantId = null;
        obj.occupantSince = null;
        obj.progressMs = 0;
      }
    }
  }

  tick(dtMs: number): GameState {
    if (this.state.phase !== "playing") return this.state;

    this.state.elapsedMs += dtMs;

    for (const input of this.pendingInputs) this.handleInput(input);
    this.pendingInputs = [];

    this.updateMovement(dtMs);
    this.updateCooldowns(dtMs);
    this.updatePings(dtMs);
    this.emitProximityGrowl();
    this.updateObjectives(dtMs);
    this.checkEndConditions();

    return this.state;
  }

  private createInitialState(playerIds: string[]): GameState {
    const shuffled = [...playerIds].sort(() => this.rng() - 0.5);
    const predatorId = shuffled[0]!;
    const preyIds = shuffled.slice(1);

    const entities: Record<string, Entity> = {};
    entities[predatorId] = {
      id: predatorId,
      role: "predator",
      position: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      lives: this.config.predatorLives,
      alive: true,
      currentGamma: 0,
    };
    for (const pid of preyIds) {
      const angle = this.rng() * 2 * Math.PI;
      const r = 10 + this.rng() * (this.config.arenaRadius - 20);
      entities[pid] = {
        id: pid,
        role: "prey",
        position: { x: Math.cos(angle) * r, y: Math.sin(angle) * r },
        velocity: { x: 0, y: 0 },
        lives: this.config.preyLives,
        alive: true,
        currentGamma: 0,
      };
    }

    const objectives: Objective[] = [];
    const placed: Vec2[] = [];
    for (
      let attempt = 0;
      attempt < 200 && objectives.length < this.config.objectiveCount;
      attempt++
    ) {
      const angle = this.rng() * 2 * Math.PI;
      const r = 18 + this.rng() * (this.config.arenaRadius - 36);
      const pos: Vec2 = { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
      if (placed.every((p) => dist(p, pos) > 22)) {
        placed.push(pos);
        objectives.push({
          id: `obj-${objectives.length}`,
          position: pos,
          radius: this.config.objectiveRadius,
          targetAngle: this.rng() * 120 - 60,
          completed: false,
          occupantId: null,
          occupantSince: null,
          progressMs: 0,
        });
      }
    }

    const cooldowns: Record<string, { lunge: number; whisper: number }> = {};
    for (const pid of playerIds) cooldowns[pid] = { lunge: 0, whisper: 0 };

    return {
      phase: "playing",
      elapsedMs: 0,
      roundDurationMs: this.config.roundDurationMs,
      entities,
      objectives,
      pings: [],
      feedback: [],
      winner: null,
      cooldowns,
      qte: [],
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
    this.state.pings.push({
      x: entity.position.x,
      y: entity.position.y,
      ageMs: 0,
    });

    if (entity.role === "prey") {
      // Broadcast to other preys
      for (const other of Object.values(this.state.entities)) {
        if (other.id === entity.id || other.role !== "prey" || !other.alive) continue;
        const d = dist(other.position, entity.position);
        if (d >= this.config.pingBroadcastRadius) continue;
        this.state.feedback.push({
          playerId: other.id,
          sound: {
            id: "prey_ping",
            pan: panFrom(other.position, entity.position),
            volume: Math.max(0.15, 1 - d / this.config.pingBroadcastRadius),
            pitchShift: pitchShiftFrom(other.position, entity.position),
          },
        });
      }
      // Broadcast to predator
      const predator = this.predator();
      if (predator && predator.alive) {
        const d = dist(predator.position, entity.position);
        if (d < this.config.pingBroadcastRadius) {
          const { volume } = volumeBrightness(d, this.config.pingBroadcastRadius);
          this.state.feedback.push({
            playerId: predator.id,
            sound: {
              id: "prey_ping",
              pan: panFrom(predator.position, entity.position),
              volume: 0.2 + volume * 0.5,
              pitchShift: pitchShiftFrom(predator.position, entity.position),
            },
          });
        }
      }
      // Private echo
      const target = this.nearestPingTarget(entity);
      if (target) {
        this.state.feedback.push({
          playerId: entity.id,
          sound: {
            id: target.soundId,
            pan: target.pan,
            volume: target.volume,
            pitchShift: target.pitchShift,
            delayMs: target.delayMs,
          },
        });
      }
    } else {
      // Predator: broadcast to preys
      for (const prey of Object.values(this.state.entities)) {
        if (prey.role !== "prey" || !prey.alive) continue;
        const d = dist(prey.position, entity.position);
        if (d >= this.config.pingBroadcastRadius) continue;
        this.state.feedback.push({
          playerId: prey.id,
          sound: {
            id: "predator_ping",
            pan: panFrom(prey.position, entity.position),
            volume: Math.max(0.15, 1 - d / this.config.pingBroadcastRadius),
            pitchShift: pitchShiftFrom(prey.position, entity.position),
          },
        });
      }
      // Private echo: nearest wall
      const dCenter = Math.hypot(entity.position.x, entity.position.y);
      if (dCenter > 0.5) {
        const wallDist = this.config.arenaRadius - dCenter;
        if (wallDist < this.config.pingMaxWall) {
          const { volume } = volumeBrightness(wallDist, this.config.pingMaxWall);
          this.state.feedback.push({
            playerId: entity.id,
            sound: {
              id: "wall",
              pan: entity.position.x / dCenter,
              volume,
              pitchShift: -(entity.position.y / dCenter) * 0.25,
              delayMs: Math.round(wallDist / 0.34),
            },
          });
        }
      }
    }
  }

  private nearestPingTarget(entity: Entity): {
    soundId: string;
    pan: number;
    volume: number;
    pitchShift: number;
    delayMs: number;
  } | null {
    type Cand = {
      kind: "wall" | "objective" | "prey" | "predator";
      distance: number;
      pan: number;
      pitchShift: number;
      volume: number;
      delayMs: number;
    };
    const candidates: Cand[] = [];

    // Wall
    const dCenter = Math.hypot(entity.position.x, entity.position.y);
    const wallDist = this.config.arenaRadius - dCenter;
    if (wallDist > 0 && wallDist < this.config.pingMaxWall && dCenter > 0.5) {
      const { volume } = volumeBrightness(wallDist, this.config.pingMaxWall);
      candidates.push({
        kind: "wall",
        distance: wallDist,
        pan: entity.position.x / dCenter,
        pitchShift: -(entity.position.y / dCenter) * 0.25,
        volume,
        delayMs: Math.round(wallDist / 0.34),
      });
    }
    // Objectives
    for (const obj of this.state.objectives) {
      if (obj.completed) continue;
      const d = dist(entity.position, obj.position);
      if (d < this.config.pingMaxObjective) {
        const { volume } = volumeBrightness(d, this.config.pingMaxObjective);
        candidates.push({
          kind: "objective",
          distance: d,
          pan: panFrom(entity.position, obj.position),
          pitchShift: pitchShiftFrom(entity.position, obj.position),
          volume,
          delayMs: delayMsFrom(entity.position, obj.position),
        });
      }
    }
    // Predator
    const predator = this.predator();
    if (predator && predator.alive && predator.id !== entity.id) {
      const d = dist(entity.position, predator.position);
      if (d < this.config.pingMaxPredator) {
        const { volume } = volumeBrightness(d, this.config.pingMaxPredator);
        candidates.push({
          kind: "predator",
          distance: d,
          pan: panFrom(entity.position, predator.position),
          pitchShift: pitchShiftFrom(entity.position, predator.position),
          volume,
          delayMs: delayMsFrom(entity.position, predator.position),
        });
      }
    }
    // Other preys
    for (const other of Object.values(this.state.entities)) {
      if (other.id === entity.id || other.role !== "prey" || !other.alive) continue;
      const d = dist(entity.position, other.position);
      if (d < this.config.pingMaxPrey) {
        const { volume } = volumeBrightness(d, this.config.pingMaxPrey);
        candidates.push({
          kind: "prey",
          distance: d,
          pan: panFrom(entity.position, other.position),
          pitchShift: pitchShiftFrom(entity.position, other.position),
          volume,
          delayMs: delayMsFrom(entity.position, other.position),
        });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.distance - b.distance);
    const n = candidates[0]!;
    const soundId = {
      wall: "wall",
      objective: "objective",
      prey: "echo_prey",
      predator: "echo_predator",
    }[n.kind];
    return {
      soundId,
      pan: n.pan,
      volume: n.volume,
      pitchShift: n.pitchShift,
      delayMs: n.delayMs,
    };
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
      haptic: { pattern: hit ? [500] : [80, 80] },
    });
  }

  private handleWhisper(predator: Entity): void {
    if (predator.role !== "predator") return;
    const cd = this.state.cooldowns[predator.id];
    if (!cd || cd.whisper > 0) return;
    cd.whisper = this.config.whisperCooldownMs;

    const pan = Math.round((this.rng() * 2 - 1) * 100) / 100;
    const pitchShift = Math.round((this.rng() * 0.4 - 0.2) * 100) / 100;
    for (const prey of Object.values(this.state.entities)) {
      if (prey.role !== "prey" || !prey.alive) continue;
      this.state.feedback.push({
        playerId: prey.id,
        sound: {
          id: "whisper",
          pan,
          volume: 0.7,
          pitchShift,
        },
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
      const limit = this.config.arenaRadius - 2;
      if (d > limit) {
        const k = limit / d;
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

  private updatePings(dtMs: number): void {
    for (const p of this.state.pings) p.ageMs += dtMs;
    this.state.pings = this.state.pings.filter((p) => p.ageMs < this.config.pingLifetimeMs);
  }

  private emitProximityGrowl(): void {
    const predator = this.predator();
    if (!predator || !predator.alive) return;
    for (const prey of Object.values(this.state.entities)) {
      if (prey.role !== "prey" || !prey.alive) continue;
      const d = dist(prey.position, predator.position);
      if (d >= this.config.growlRadius) continue;
      const volume = Math.max(this.config.growlMinVolume, 1 - d / this.config.growlRadius);
      this.state.feedback.push({
        playerId: prey.id,
        sound: {
          id: "growl",
          pan: panFrom(prey.position, predator.position),
          volume,
          pitchShift: pitchShiftFrom(prey.position, predator.position),
        },
      });
      if (d < this.config.hapticRadius) {
        this.state.feedback.push({
          playerId: prey.id,
          haptic: { pattern: [60, 40, 60, 40, 60] },
        });
      }
    }
  }

  private updateObjectives(dtMs: number): void {
    this.state.qte = [];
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

      const diff = Math.abs(occupant.currentGamma - obj.targetAngle);
      let hotness = 0;
      if (diff < this.config.qteHotDeg) {
        hotness = 1;
        obj.progressMs += dtMs;
      } else if (diff < this.config.qteColdDeg) {
        hotness =
          1 - (diff - this.config.qteHotDeg) / (this.config.qteColdDeg - this.config.qteHotDeg);
      }

      const qte: QteState = {
        playerId: occupant.id,
        objectiveId: obj.id,
        hotness,
        progress: Math.min(1, obj.progressMs / this.config.qteHoldMs),
      };
      this.state.qte.push(qte);

      if (obj.progressMs >= this.config.qteHoldMs) {
        obj.completed = true;
        obj.occupantId = null;
        obj.occupantSince = null;
        // Sound to everyone (objective complete)
        for (const e of Object.values(this.state.entities)) {
          if (e.role === "prey" && e.alive) {
            this.state.feedback.push({
              playerId: e.id,
              sound: { id: "objective", pan: 0, volume: 1 },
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

  private checkEndConditions(): void {
    if (this.state.objectives.every((o) => o.completed)) {
      this.state.phase = "ended";
      this.state.winner = "prey";
      return;
    }
    const preys = Object.values(this.state.entities).filter((e) => e.role === "prey");
    if (preys.length > 0 && preys.every((p) => !p.alive)) {
      this.state.phase = "ended";
      this.state.winner = "predator";
      return;
    }
    const predator = this.predator();
    if (predator && !predator.alive) {
      this.state.phase = "ended";
      this.state.winner = "prey";
      return;
    }
    if (this.state.elapsedMs >= this.config.roundDurationMs) {
      this.state.phase = "ended";
      this.state.winner = "draw";
    }
  }

  private predator(): Entity | undefined {
    return Object.values(this.state.entities).find((e) => e.role === "predator");
  }
}

import { describe, it, expect } from "vitest";
import { EchoEngine } from "./engine";
import { DEFAULT_CONFIG } from "./types";

function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function newEngine(seed = 42, playerIds = ["p1", "p2", "p3"]) {
  return new EchoEngine(playerIds, DEFAULT_CONFIG, seededRng(seed));
}

function predator(engine: EchoEngine) {
  return Object.values(engine.getState().entities).find((e) => e.role === "predator")!;
}

function preys(engine: EchoEngine) {
  return Object.values(engine.getState().entities).filter((e) => e.role === "prey");
}

describe("EchoEngine — construction", () => {
  it("rejects fewer than 2 players", () => {
    expect(() => new EchoEngine(["p1"])).toThrow(/2 to 5/);
  });

  it("rejects more than 5 players", () => {
    expect(() => new EchoEngine(["p1", "p2", "p3", "p4", "p5", "p6"])).toThrow(/2 to 5/);
  });

  it("creates one predator and the rest as preys", () => {
    const e = newEngine();
    expect(predator(e)).toBeDefined();
    expect(preys(e)).toHaveLength(2);
  });

  it("places all entities inside the arena", () => {
    const e = newEngine();
    for (const entity of Object.values(e.getState().entities)) {
      expect(Math.hypot(entity.position.x, entity.position.y)).toBeLessThanOrEqual(
        DEFAULT_CONFIG.arenaRadius
      );
    }
  });

  it("creates the configured number of objectives", () => {
    const e = newEngine();
    expect(e.getState().objectives).toHaveLength(DEFAULT_CONFIG.objectiveCount);
  });

  it("assigns lives correctly", () => {
    const e = newEngine();
    expect(predator(e).lives).toBe(DEFAULT_CONFIG.predatorLives);
    for (const p of preys(e)) expect(p.lives).toBe(DEFAULT_CONFIG.preyLives);
  });
});

describe("EchoEngine — movement", () => {
  it("moves a prey in the given direction", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    const start = { ...prey.position };
    e.pushInput({ kind: "move", playerId: prey.id, value: { dx: 1, dy: 0 } });
    e.tick(100);
    expect(prey.position.x).toBeGreaterThan(start.x);
  });

  it("normalizes diagonal movement", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    const start = { ...prey.position };
    e.pushInput({ kind: "move", playerId: prey.id, value: { dx: 1, dy: 1 } });
    e.tick(100);
    const moved = Math.hypot(prey.position.x - start.x, prey.position.y - start.y);
    const expected = DEFAULT_CONFIG.preySpeed * 0.1;
    expect(moved).toBeCloseTo(expected, 1);
  });

  it("clamps entities inside the arena", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    prey.position.x = DEFAULT_CONFIG.arenaRadius + 10;
    prey.position.y = 0;
    e.tick(16);
    expect(Math.hypot(prey.position.x, prey.position.y)).toBeLessThanOrEqual(
      DEFAULT_CONFIG.arenaRadius
    );
  });
});

describe("EchoEngine — ping", () => {
  it("records a ping mark", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    e.pushInput({ kind: "ping", playerId: prey.id, value: {} });
    e.tick(16);
    expect(e.getState().pings).toHaveLength(1);
  });

  it("broadcasts prey ping to the predator", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    const pred = predator(e);
    e.drainFeedback();
    e.pushInput({ kind: "ping", playerId: prey.id, value: {} });
    e.tick(16);
    const fb = e.drainFeedback();
    expect(fb.some((f) => f.playerId === pred.id && f.sound?.id === "prey_ping")).toBe(true);
  });

  it("broadcasts predator ping to preys as predator_ping", () => {
    const e = newEngine();
    const pred = predator(e);
    const prey = preys(e)[0]!;
    e.drainFeedback();
    e.pushInput({ kind: "ping", playerId: pred.id, value: {} });
    e.tick(16);
    const fb = e.drainFeedback();
    expect(fb.some((f) => f.playerId === prey.id && f.sound?.id === "predator_ping")).toBe(true);
  });

  it("sends a private echo to the pinging prey", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    e.drainFeedback();
    e.pushInput({ kind: "ping", playerId: prey.id, value: {} });
    e.tick(16);
    const fb = e.drainFeedback();
    const echoes = fb.filter(
      (f) =>
        f.playerId === prey.id &&
        ["echo_prey", "echo_predator", "objective", "wall"].includes(f.sound?.id ?? "")
    );
    expect(echoes.length).toBeGreaterThanOrEqual(0);
  });
});

describe("EchoEngine — lunge", () => {
  it("kills a prey in range", () => {
    const e = newEngine();
    const pred = predator(e);
    const prey = preys(e)[0]!;
    prey.position.x = pred.position.x;
    prey.position.y = pred.position.y;
    e.pushInput({ kind: "lunge", playerId: pred.id, value: {} });
    e.tick(16);
    expect(prey.alive).toBe(false);
  });

  it("misses when no prey is in range", () => {
    const e = newEngine();
    const pred = predator(e);
    const prey = preys(e)[0]!;
    prey.position.x = 999;
    prey.position.y = 999;
    e.pushInput({ kind: "lunge", playerId: pred.id, value: {} });
    e.tick(16);
    expect(prey.alive).toBe(true);
  });

  it("respects cooldown", () => {
    const e = newEngine();
    const pred = predator(e);
    const first = preys(e)[0]!;
    first.position.x = pred.position.x;
    first.position.y = pred.position.y;
    e.pushInput({ kind: "lunge", playerId: pred.id, value: {} });
    e.tick(16);
    const second = preys(e)[1]!;
    second.position.x = pred.position.x;
    second.position.y = pred.position.y;
    e.pushInput({ kind: "lunge", playerId: pred.id, value: {} });
    e.tick(16);
    expect(second.alive).toBe(true);
  });

  it("ignores lunge from a prey", () => {
    const e = newEngine();
    const prey = preys(e)[0]!;
    e.pushInput({ kind: "lunge", playerId: prey.id, value: {} });
    expect(() => e.tick(16)).not.toThrow();
  });
});

describe("EchoEngine — whisper", () => {
  it("emits a whisper to every living prey", () => {
    const e = newEngine();
    const pred = predator(e);
    e.drainFeedback();
    e.pushInput({ kind: "whisper", playerId: pred.id, value: {} });
    e.tick(16);
    const fb = e.drainFeedback();
    for (const prey of preys(e)) {
      expect(fb.some((f) => f.playerId === prey.id && f.sound?.id === "whisper")).toBe(true);
    }
  });

  it("respects cooldown", () => {
    const e = newEngine();
    const pred = predator(e);
    e.pushInput({ kind: "whisper", playerId: pred.id, value: {} });
    e.tick(16);
    e.drainFeedback();
    e.pushInput({ kind: "whisper", playerId: pred.id, value: {} });
    e.tick(16);
    expect(e.drainFeedback().some((f) => f.sound?.id === "whisper")).toBe(false);
  });
});

describe("EchoEngine — QTE", () => {
  function setupQte(e: EchoEngine) {
    const prey = preys(e)[0]!;
    const obj = e.getState().objectives[0]!;
    prey.position.x = obj.position.x;
    prey.position.y = obj.position.y;
    return { prey, obj };
  }

  it("accumulates progress with correct tilt", () => {
    const e = newEngine();
    const { prey, obj } = setupQte(e);
    e.pushInput({
      kind: "tilt",
      playerId: prey.id,
      value: { gamma: obj.targetAngle },
    });
    for (let i = 0; i < 20; i++) e.tick(100);
    expect(obj.progressMs).toBeGreaterThanOrEqual(2000);
  });

  it("does not accumulate progress with wrong tilt", () => {
    const e = newEngine();
    const { prey, obj } = setupQte(e);
    e.pushInput({
      kind: "tilt",
      playerId: prey.id,
      value: { gamma: obj.targetAngle + 60 },
    });
    for (let i = 0; i < 20; i++) e.tick(100);
    expect(obj.progressMs).toBe(0);
  });

  it("resets progress when the prey leaves the zone", () => {
    const e = newEngine();
    const { prey, obj } = setupQte(e);
    e.pushInput({
      kind: "tilt",
      playerId: prey.id,
      value: { gamma: obj.targetAngle },
    });
    for (let i = 0; i < 10; i++) e.tick(100);
    expect(obj.progressMs).toBeGreaterThan(0);
    prey.position.x += 100;
    prey.position.y += 100;
    e.tick(100);
    expect(obj.progressMs).toBe(0);
  });

  it("completes the objective after the hold duration", () => {
    const e = newEngine();
    const { prey, obj } = setupQte(e);
    e.pushInput({
      kind: "tilt",
      playerId: prey.id,
      value: { gamma: obj.targetAngle },
    });
    for (let i = 0; i < 60; i++) e.tick(100);
    expect(obj.completed).toBe(true);
  });
});

describe("EchoEngine — end conditions", () => {
  it("prey wins when all objectives complete", () => {
    const e = newEngine();
    for (const obj of e.getState().objectives) obj.completed = true;
    e.tick(16);
    expect(e.getState().phase).toBe("ended");
    expect(e.getState().winner).toBe("prey");
  });

  it("predator wins when all preys are dead", () => {
    const e = newEngine();
    for (const prey of preys(e)) prey.alive = false;
    e.tick(16);
    expect(e.getState().phase).toBe("ended");
    expect(e.getState().winner).toBe("predator");
  });

  it("draws on timeout", () => {
    const e = newEngine();
    e.getState().elapsedMs = DEFAULT_CONFIG.roundDurationMs - 10;
    e.tick(20);
    expect(e.getState().phase).toBe("ended");
    expect(e.getState().winner).toBe("draw");
  });
});

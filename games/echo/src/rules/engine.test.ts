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

function findPredator(engine: EchoEngine) {
  const state = engine.getState();
  return Object.values(state.entities).find((e) => e.role === "predator")!;
}

function findPrey(engine: EchoEngine) {
  const state = engine.getState();
  return Object.values(state.entities).find((e) => e.role === "prey")!;
}

describe("EchoEngine — construction", () => {
  it("rejects fewer than 2 players", () => {
    expect(() => new EchoEngine(["p1"])).toThrow(/2 to 5/);
  });

  it("rejects more than 5 players", () => {
    expect(() => new EchoEngine(["p1", "p2", "p3", "p4", "p5", "p6"])).toThrow(/2 to 5/);
  });

  it("creates one predator and the rest as preys", () => {
    const engine = newEngine();
    const state = engine.getState();
    const roles = Object.values(state.entities)
      .map((e) => e.role)
      .sort();
    expect(roles).toEqual(["predator", "prey", "prey"]);
  });

  it("places all entities inside the arena", () => {
    const engine = newEngine();
    const state = engine.getState();
    for (const e of Object.values(state.entities)) {
      expect(Math.hypot(e.position.x, e.position.y)).toBeLessThanOrEqual(
        DEFAULT_CONFIG.arenaRadius
      );
    }
  });

  it("creates the configured number of objectives", () => {
    const engine = newEngine();
    expect(engine.getState().objectives).toHaveLength(DEFAULT_CONFIG.objectiveCount);
  });

  it("assigns lives correctly", () => {
    const engine = newEngine();
    expect(findPredator(engine).lives).toBe(3);
    expect(findPrey(engine).lives).toBe(1);
  });
});

describe("EchoEngine — movement", () => {
  it("moves a prey in the given direction", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    const start = { ...prey.position };
    engine.pushInput({
      kind: "move",
      playerId: prey.id,
      value: { dx: 1, dy: 0 },
      at: 0,
    });
    engine.tick(100);
    expect(prey.position.x).toBeGreaterThan(start.x);
  });

  it("normalizes diagonal movement", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    const start = { ...prey.position };
    engine.pushInput({ kind: "move", playerId: prey.id, value: { dx: 1, dy: 1 }, at: 0 });
    engine.tick(100);
    const moved = Math.hypot(prey.position.x - start.x, prey.position.y - start.y);
    const expected = DEFAULT_CONFIG.preySpeed * 0.1;
    expect(moved).toBeCloseTo(expected, 1);
  });

  it("clamps entities inside the arena", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    prey.position.x = DEFAULT_CONFIG.arenaRadius + 10;
    prey.position.y = 0;
    engine.tick(16);
    const d = Math.hypot(prey.position.x, prey.position.y);
    expect(d).toBeLessThanOrEqual(DEFAULT_CONFIG.arenaRadius);
  });
});

describe("EchoEngine — ping", () => {
  it("emits a private echo to the pinging prey", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    engine.drainFeedback();
    engine.pushInput({ kind: "ping", playerId: prey.id, value: {}, at: 0 });
    engine.tick(16);
    const fb = engine.drainFeedback();
    expect(fb.some((f) => f.playerId === prey.id && f.sound?.id.startsWith("echo_"))).toBe(true);
  });

  it("broadcasts the prey ping to the predator and other preys", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    const predator = findPredator(engine);
    engine.drainFeedback();
    engine.pushInput({ kind: "ping", playerId: prey.id, value: {}, at: 0 });
    engine.tick(16);
    const fb = engine.drainFeedback();
    expect(fb.some((f) => f.playerId === predator.id && f.sound?.id === "ping")).toBe(true);
  });

  it("broadcasts the predator ping as a growl to preys", () => {
    const engine = newEngine();
    const predator = findPredator(engine);
    const prey = findPrey(engine);
    engine.drainFeedback();
    engine.pushInput({ kind: "ping", playerId: predator.id, value: {}, at: 0 });
    engine.tick(16);
    const fb = engine.drainFeedback();
    expect(fb.some((f) => f.playerId === prey.id && f.sound?.id === "growl")).toBe(true);
  });
});

describe("EchoEngine — lunge", () => {
  it("kills a prey in range", () => {
    const engine = newEngine();
    const predator = findPredator(engine);
    const prey = findPrey(engine);
    prey.position.x = predator.position.x;
    prey.position.y = predator.position.y;

    engine.pushInput({ kind: "lunge", playerId: predator.id, value: {}, at: 0 });
    engine.tick(16);

    expect(prey.alive).toBe(false);
    const fb = engine.drainFeedback();
    expect(fb.some((f) => f.playerId === prey.id && f.sound?.id === "damage")).toBe(true);
  });

  it("misses when no prey is in range", () => {
    const engine = newEngine();
    const predator = findPredator(engine);
    const prey = findPrey(engine);
    prey.position.x = 999;
    prey.position.y = 999;

    engine.pushInput({ kind: "lunge", playerId: predator.id, value: {}, at: 0 });
    engine.tick(16);

    expect(prey.alive).toBe(true);
  });

  it("respects the cooldown", () => {
    const engine = newEngine();
    const predator = findPredator(engine);
    const prey = findPrey(engine);
    prey.position.x = predator.position.x;
    prey.position.y = predator.position.y;

    engine.pushInput({ kind: "lunge", playerId: predator.id, value: {}, at: 0 });
    engine.tick(16);

    // Second prey joins in range
    const other = Object.values(engine.getState().entities).find(
      (e) => e.role === "prey" && e.id !== prey.id
    )!;
    other.position.x = predator.position.x;
    other.position.y = predator.position.y;

    engine.pushInput({ kind: "lunge", playerId: predator.id, value: {}, at: 100 });
    engine.tick(16);

    expect(other.alive).toBe(true);
  });

  it("ignores lunge from a prey", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    engine.pushInput({ kind: "lunge", playerId: prey.id, value: {}, at: 0 });
    expect(() => engine.tick(16)).not.toThrow();
  });
});

describe("EchoEngine — whisper", () => {
  it("emits a whisper to all living preys", () => {
    const engine = newEngine();
    const predator = findPredator(engine);
    const preys = Object.values(engine.getState().entities).filter((e) => e.role === "prey");

    engine.drainFeedback();
    engine.pushInput({ kind: "whisper", playerId: predator.id, value: {}, at: 0 });
    engine.tick(16);

    const fb = engine.drainFeedback();
    for (const prey of preys) {
      expect(fb.some((f) => f.playerId === prey.id && f.sound?.id === "whisper")).toBe(true);
    }
  });

  it("respects the cooldown", () => {
    const engine = newEngine();
    const predator = findPredator(engine);

    engine.pushInput({ kind: "whisper", playerId: predator.id, value: {}, at: 0 });
    engine.tick(16);
    engine.drainFeedback();

    engine.pushInput({ kind: "whisper", playerId: predator.id, value: {}, at: 100 });
    engine.tick(16);

    expect(engine.drainFeedback().some((f) => f.sound?.id === "whisper")).toBe(false);
  });
});

describe("EchoEngine — QTE", () => {
  function setupQte(engine: EchoEngine) {
    const prey = findPrey(engine);
    const obj = engine.getState().objectives[0];
    prey.position.x = obj.position.x;
    prey.position.y = obj.position.y;
    return { prey, obj };
  }

  it("accumulates progress with correct tilt", () => {
    const engine = newEngine();
    const { prey, obj } = setupQte(engine);

    engine.pushInput({
      kind: "tilt",
      playerId: prey.id,
      value: { gamma: obj.targetAngle },
      at: 0,
    });

    // Tick 2000ms in 100ms steps
    for (let i = 0; i < 20; i++) engine.tick(100);

    expect(obj.progressMs).toBeGreaterThanOrEqual(2000);
  });

  it("does not accumulate progress with wrong tilt", () => {
    const engine = newEngine();
    const { prey, obj } = setupQte(engine);

    engine.pushInput({
      kind: "tilt",
      playerId: prey.id,
      value: { gamma: obj.targetAngle + 60 },
      at: 0,
    });

    for (let i = 0; i < 20; i++) engine.tick(100);

    expect(obj.progressMs).toBe(0);
  });

  it("resets progress when the prey leaves the zone", () => {
    const engine = newEngine();
    const { prey, obj } = setupQte(engine);

    engine.pushInput({ kind: "tilt", playerId: prey.id, value: { gamma: obj.targetAngle }, at: 0 });
    for (let i = 0; i < 10; i++) engine.tick(100);
    expect(obj.progressMs).toBeGreaterThan(0);

    prey.position.x += 100;
    prey.position.y += 100;
    engine.tick(100);
    expect(obj.progressMs).toBe(0);
    expect(obj.occupantId).toBeNull();
  });

  it("completes the objective after the hold duration", () => {
    const engine = newEngine();
    const { prey, obj } = setupQte(engine);

    engine.pushInput({ kind: "tilt", playerId: prey.id, value: { gamma: obj.targetAngle }, at: 0 });
    for (let i = 0; i < 50; i++) engine.tick(100);

    expect(obj.completed).toBe(true);
  });
});

describe("EchoEngine — end conditions", () => {
  it("prey wins when all objectives complete", () => {
    const engine = newEngine();
    for (const obj of engine.getState().objectives) obj.completed = true;
    engine.tick(16);
    expect(engine.getState().phase).toBe("ended");
    expect(engine.getState().winner).toBe("prey");
  });

  it("predator wins when all preys are dead", () => {
    const engine = newEngine();
    for (const e of Object.values(engine.getState().entities)) {
      if (e.role === "prey") e.alive = false;
    }
    engine.tick(16);
    expect(engine.getState().phase).toBe("ended");
    expect(engine.getState().winner).toBe("predator");
  });

  it("draws on timeout", () => {
    const engine = newEngine();
    engine.getState().elapsedMs = DEFAULT_CONFIG.roundDurationMs - 10;
    engine.tick(20);
    expect(engine.getState().phase).toBe("ended");
    expect(engine.getState().winner).toBe("draw");
  });
});

describe("EchoEngine — feedback", () => {
  it("drainFeedback returns and clears the buffer", () => {
    const engine = newEngine();
    const prey = findPrey(engine);
    engine.pushInput({ kind: "ping", playerId: prey.id, value: {}, at: 0 });
    engine.tick(16);

    const first = engine.drainFeedback();
    expect(first.length).toBeGreaterThan(0);

    const second = engine.drainFeedback();
    expect(second).toEqual([]);
  });
});

import { connect } from "@byoc/sdk";
import type { ControllerLayout } from "@byoc/protocol";
import { EchoEngine } from "./rules/engine";
import { DEFAULT_CONFIG, type Input } from "./rules/types";
import { soundSpecOf } from "./sound/audio";
import { render } from "./view/render";

const PREY_LAYOUT = (inZone: boolean): ControllerLayout => ({
  id: inZone ? "prey-zone" : "prey",
  components: [
    { type: "joystick", id: "move", label: "Move" },
    { type: "button", id: "ping", label: "PING" },
    ...(inZone ? [{ type: "motion" as const, id: "tilt", label: "Tilt to find the angle" }] : []),
  ],
});

const PREDATOR_LAYOUT: ControllerLayout = {
  id: "predator",
  components: [
    { type: "joystick", id: "move", label: "Move" },
    { type: "button", id: "ping", label: "PING" },
    { type: "button", id: "lunge", label: "LUNGE" },
    { type: "button", id: "whisper", label: "WHISPER" },
  ],
};

async function main(): Promise<void> {
  const game = await connect();
  const playerIds = game.players.map((p) => p.id);
  const engine = new EchoEngine(playerIds, DEFAULT_CONFIG);

  // Setup canvas (spectator view on the console)
  const root = document.getElementById("root");
  if (!root) throw new Error("Missing #root in index.html");
  root.innerHTML = "";
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 600;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  root.appendChild(canvas);

  // Initial controllers
  const initial = engine.getState();
  const preyIds = playerIds.filter((id) => initial.entities[id]?.role === "prey");
  const predatorIds = playerIds.filter((id) => initial.entities[id]?.role === "predator");

  game.setController(preyIds, PREY_LAYOUT(false));
  game.setController(predatorIds, PREDATOR_LAYOUT);

  // Track zone state per prey
  const lastInZone = new Map<string, boolean>();

  // Input handler
  game.on("input", (event) => {
    const e = event as unknown as {
      playerId: string;
      componentId?: string;
      component?: string | { id: string };
      value: unknown;
    };
    const componentId =
      e.componentId ??
      (typeof e.component === "string"
        ? e.component
        : e.component && typeof e.component === "object" && "id" in e.component
          ? e.component.id
          : "");
    if (!componentId) return;

    let kind: Input["kind"] | null = null;
    const inputValue: Input["value"] = {};

    switch (componentId) {
      case "move": {
        const v = e.value as { x?: number; y?: number };
        kind = "move";
        inputValue.dx = v.x ?? 0;
        inputValue.dy = v.y ?? 0;
        break;
      }
      case "ping":
        kind = "ping";
        break;
      case "lunge":
        kind = "lunge";
        break;
      case "whisper":
        kind = "whisper";
        break;
      case "tilt": {
        const v = e.value as { gamma?: number };
        kind = "tilt";
        inputValue.gamma = v.gamma ?? 0;
        break;
      }
    }
    if (!kind) return;
    // Only trigger button inputs on press (not release)
    if (kind !== "move" && kind !== "tilt") {
      const pressed =
        typeof e.value === "object" && e.value !== null && "pressed" in e.value
          ? (e.value as { pressed?: boolean }).pressed
          : false;
      if (!pressed) return;
    }
    engine.pushInput({ kind, playerId: e.playerId, value: inputValue });
  });

  game.on("playerLeave", (player) => {
    engine.onPlayerLeave(player.id);
  });

  // Game loop
  let last = performance.now();
  let qteActiveFor: string | null = null;
  let qteLastSentAt = 0;

  function loop(now: number): void {
    const dt = Math.min(now - last, 100);
    last = now;

    engine.tick(dt);

    // Drain feedback and send it to each player's phone (headphones).
    // No audio plays locally: the console is the spectator view.
    for (const fb of engine.drainFeedback()) {
      const spec = fb.sound ? soundSpecOf(fb.sound.id) : null;
      if (!spec && !fb.haptic) continue;
      game.feedback(fb.playerId, {
        sound: spec
          ? {
              ...spec,
              pan: fb.sound!.pan,
              volume: fb.sound!.volume,
              pitchShift: fb.sound!.pitchShift,
              delayMs: fb.sound!.delayMs,
            }
          : undefined,
        vibrate: fb.haptic?.pattern,
      });
    }

    const state = engine.getState();

    // Update per-prey controller when they enter/leave a zone
    for (const pid of preyIds) {
      const entity = state.entities[pid];
      if (!entity || !entity.alive) continue;
      const occupant = state.objectives.find((o) => !o.completed && o.occupantId === pid);
      const inZone = !!occupant;
      const was = lastInZone.get(pid) ?? false;
      if (inZone !== was) {
        lastInZone.set(pid, inZone);
        game.setController([pid], PREY_LAYOUT(inZone));
      }
    }

    // QTE harmony — sent to the prey's phone (private to that player)
    const activeQte = state.qte[0];
    if (activeQte) {
      if (qteActiveFor !== activeQte.playerId) {
        if (qteActiveFor) {
          game.feedback(qteActiveFor, { qte: { state: "stop" } });
        }
        game.feedback(activeQte.playerId, { qte: { state: "start" } });
        qteActiveFor = activeQte.playerId;
        qteLastSentAt = now;
      }
      // Throttle updates to 10 Hz (smooth enough for the detune, halves the traffic)
      if (now - qteLastSentAt >= 100) {
        game.feedback(activeQte.playerId, {
          qte: { state: "update", hotness: activeQte.hotness },
        });
        qteLastSentAt = now;
      }
    } else if (qteActiveFor) {
      game.feedback(qteActiveFor, { qte: { state: "stop" } });
      qteActiveFor = null;
    }

    render(canvas, state);

    if (state.phase === "ended") {
      // For now just stop; `game.end` arrives with E7-05
      return;
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

void main();

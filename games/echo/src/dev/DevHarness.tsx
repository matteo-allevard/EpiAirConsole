import { useEffect, useRef, useState } from "react";
import { EchoEngine } from "../rules/engine";
import { DEFAULT_CONFIG } from "../rules/types";
import { createSynth } from "../sound/synth";
import { SpectatorView } from "../view/SpectatorView";
import { DevController } from "./DevController";

const PLAYER_IDS = ["p1", "p2", "p3"];

export function DevHarness() {
  const [engine, setEngine] = useState(() => new EchoEngine(PLAYER_IDS, DEFAULT_CONFIG));
  const [version, setVersion] = useState(0);
  const [focusedId, setFocusedId] = useState<string>(PLAYER_IDS[0]);
  const synthRef = useRef(createSynth());
  const focusedRef = useRef(focusedId);
  focusedRef.current = focusedId;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;

      engine.tick(dt);
      const feedback = engine.drainFeedback();
      for (const fb of feedback) {
        if (fb.playerId === focusedRef.current && fb.sound) {
          synthRef.current.play(fb.sound);
        }
      }
      setVersion((v) => v + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  function restart() {
    setEngine(new EchoEngine(PLAYER_IDS, DEFAULT_CONFIG));
    setVersion(0);
  }

  const state = engine.getState();
  const ended = state.phase === "ended";

  return (
    <div className="dev-harness">
      <SpectatorView state={state} focusedPlayerId={focusedId} />

      {ended && (
        <div className="end-overlay">
          <div className="end-title">
            {state.winner === "prey"
              ? "PREYS ESCAPED"
              : state.winner === "predator"
                ? "PREDATOR FEASTS"
                : "DRAW"}
          </div>
          <button className="btn-primary" onClick={restart}>
            Play again
          </button>
        </div>
      )}

      <div className="controllers-grid" data-version={version}>
        {PLAYER_IDS.map((pid) => (
          <DevController
            key={pid}
            playerId={pid}
            entity={state.entities[pid]}
            state={state}
            isFocused={focusedId === pid}
            onFocus={() => setFocusedId(pid)}
            onInput={(input) => engine.pushInput({ ...input, at: state.elapsedMs })}
          />
        ))}
      </div>
    </div>
  );
}

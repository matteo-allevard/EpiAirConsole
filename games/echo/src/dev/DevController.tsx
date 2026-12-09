import { useRef } from "react";
import type { Entity, GameState, Input, Objective, Role } from "../rules/types";

const COLORS: Record<Role, string> = {
  prey: "#06d6a0",
  predator: "#ef476f",
};

export function DevController({
  playerId,
  entity,
  state,
  isFocused,
  onFocus,
  onInput,
}: {
  playerId: string;
  entity: Entity | undefined;
  state: GameState;
  isFocused: boolean;
  onFocus: () => void;
  onInput: (input: Omit<Input, "at">) => void;
}) {
  const joyRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  if (!entity) return null;

  const role = entity.role;
  const color = COLORS[role];
  const cd = state.cooldowns[playerId];
  const zone = state.objectives.find((o) => o.occupantId === playerId);
  const hotness = computeHotness(entity, zone);

  function updateJoy(e: React.PointerEvent) {
    const el = joyRef.current;
    const knob = knobRef.current;
    if (!el || !knob) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2);
    let dy = (e.clientY - cy) / (r.height / 2);
    const n = Math.hypot(dx, dy);
    if (n > 1) {
      dx /= n;
      dy /= n;
    }
    knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
    onInput({
      kind: "move",
      playerId,
      value: { dx: +dx.toFixed(2), dy: +dy.toFixed(2) },
    });
  }

  return (
    <div
      className={`dev-controller ${isFocused ? "focused" : ""}`}
      style={{ borderColor: isFocused ? color : "#2b3a5c" }}
      onClick={onFocus}
    >
      <div className="dev-header" style={{ color }}>
        {role === "prey" ? "PREY" : "PREDATOR"}
        {isFocused && <span className="focused-badge">● FOCUS</span>}
      </div>

      {!entity.alive && <div className="dev-dead">DEAD</div>}

      {entity.alive && (
        <>
          <div
            ref={joyRef}
            className="dev-joystick"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              updateJoy(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons) updateJoy(e);
            }}
            onPointerUp={() => {
              if (knobRef.current) knobRef.current.style.transform = "translate(0,0)";
              onInput({ kind: "move", playerId, value: { dx: 0, dy: 0 } });
            }}
          >
            <div ref={knobRef} className="dev-knob" style={{ background: color }} />
          </div>

          <div className="dev-buttons">
            <button
              className="dev-btn"
              onClick={() => onInput({ kind: "ping", playerId, value: {} })}
            >
              PING
            </button>

            {role === "predator" && (
              <>
                <button
                  className="dev-btn danger"
                  disabled={cd.lunge > 0}
                  onClick={() => onInput({ kind: "lunge", playerId, value: {} })}
                >
                  LUNGE {cd.lunge > 0 ? `(${Math.ceil(cd.lunge / 1000)}s)` : ""}
                </button>
                <button
                  className="dev-btn warn"
                  disabled={cd.whisper > 0}
                  onClick={() => onInput({ kind: "whisper", playerId, value: {} })}
                >
                  WHISPER {cd.whisper > 0 ? `(${Math.ceil(cd.whisper / 1000)}s)` : ""}
                </button>
              </>
            )}
          </div>

          {role === "prey" && zone && (
            <div className="dev-tilt">
              <div className="dev-tilt-label" style={{ color: hotColor(hotness) }}>
                {hotness > 0.85 ? "🔥 HOLD" : hotness > 0.4 ? "warming…" : "cold"}
              </div>
              <input
                type="range"
                min="-60"
                max="60"
                step="1"
                defaultValue={0}
                onChange={(e) =>
                  onInput({
                    kind: "tilt",
                    playerId,
                    value: { gamma: Number(e.target.value) },
                  })
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function computeHotness(entity: Entity, zone: Objective | undefined): number {
  if (!zone) return 0;
  const diff = Math.abs((entity.currentGamma ?? 0) - zone.targetAngle);
  return Math.max(0, 1 - diff / 30);
}

function hotColor(h: number): string {
  if (h > 0.85) return "#06d6a0";
  if (h > 0.4) return "#ffca3a";
  return "#ef476f";
}

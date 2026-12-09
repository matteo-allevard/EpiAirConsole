import { useEffect, useRef } from "react";
import type { GameState } from "../rules/types";

const PLAYER_COLORS = ["#06d6a0", "#00e5ff", "#c77dff", "#ffca3a", "#f78c6b"];

export function SpectatorView({
  state,
  focusedPlayerId,
}: {
  state: GameState;
  focusedPlayerId: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const R = 50;
    const scale = Math.min(W, H) / (R * 2 + 8);
    const cx = W / 2;
    const cy = H / 2;
    const px = (x: number) => cx + x * scale;
    const py = (y: number) => cy + y * scale;

    ctx.fillStyle = "#050810";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#2b3a5c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R * scale, 0, Math.PI * 2);
    ctx.stroke();

    for (const obj of state.objectives) {
      ctx.fillStyle = obj.completed ? "#222" : "#ffd23f";
      ctx.beginPath();
      ctx.arc(px(obj.position.x), py(obj.position.y), obj.radius * scale, 0, Math.PI * 2);
      ctx.globalAlpha = 0.3;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = obj.completed ? "#333" : "#ffd23f";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(obj.position.x), py(obj.position.y), obj.radius * scale, 0, Math.PI * 2);
      ctx.stroke();

      if (!obj.completed && obj.progressMs > 0 && obj.occupantId) {
        const pct = Math.min(1, obj.progressMs / 4000);
        ctx.fillStyle = "#06d6a0";
        ctx.fillRect(
          px(obj.position.x) - 20,
          py(obj.position.y) + obj.radius * scale + 6,
          40 * pct,
          4
        );
      }
    }

    const preyEntities = Object.values(state.entities).filter((e) => e.role === "prey");
    preyEntities.forEach((e, i) => {
      const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
      ctx.fillStyle = e.alive ? color : "#333";
      ctx.beginPath();
      ctx.arc(px(e.position.x), py(e.position.y), 8, 0, Math.PI * 2);
      ctx.fill();

      if (e.id === focusedPlayerId) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px(e.position.x), py(e.position.y), 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    const pred = Object.values(state.entities).find((e) => e.role === "predator");
    if (pred) {
      ctx.fillStyle = pred.alive ? "#ef476f" : "#333";
      ctx.beginPath();
      ctx.arc(px(pred.position.x), py(pred.position.y), 12, 0, Math.PI * 2);
      ctx.fill();

      if (pred.id === focusedPlayerId) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px(pred.position.x), py(pred.position.y), 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const remaining = Math.max(0, Math.ceil((120_000 - state.elapsedMs) / 1000));
    ctx.fillStyle = "#8b94ad";
    ctx.font = "16px monospace";
    ctx.fillText(`ECHO — ${remaining}s`, 12, 24);

    const completed = state.objectives.filter((o) => o.completed).length;
    ctx.fillText(`Objectives: ${completed}/${state.objectives.length}`, 12, 48);
  }, [state, focusedPlayerId]);

  return <canvas ref={canvasRef} width={800} height={400} className="spectator-canvas" />;
}

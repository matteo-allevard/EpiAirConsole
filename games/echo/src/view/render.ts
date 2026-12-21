import type { GameState } from "../rules/types";

const PREY_COLORS = ["#06d6a0", "#00e5ff", "#c77dff", "#ffca3a", "#f78c6b"];

export function render(canvas: HTMLCanvasElement, state: GameState): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const R = 55;
  const scale = Math.min(W, H) / (R * 2 + 8);
  const cx = W / 2;
  const cy = H / 2;
  const px = (x: number) => cx + x * scale;
  const py = (y: number) => cy + y * scale;

  ctx.fillStyle = "#050810";
  ctx.fillRect(0, 0, W, H);

  // Arena
  ctx.strokeStyle = "#3a2f5e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, R * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Pings (ripples)
  for (const p of state.pings) {
    const t = p.ageMs / 1500;
    const alpha = Math.max(0, 1 - t);
    ctx.strokeStyle = `rgba(0,229,255,${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px(p.x), py(p.y), 8 + t * 60, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Objectives
  for (const obj of state.objectives) {
    ctx.strokeStyle = obj.completed ? "#333" : "#ffd23f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px(obj.position.x), py(obj.position.y), obj.radius * scale, 0, Math.PI * 2);
    ctx.stroke();

    if (!obj.completed && obj.progressMs > 0) {
      const pct = Math.min(1, obj.progressMs / 5000);
      ctx.fillStyle = "#06d6a0";
      ctx.fillRect(
        px(obj.position.x) - 20,
        py(obj.position.y) + obj.radius * scale + 6,
        40 * pct,
        4
      );
    }
  }

  // Preys
  const preys = Object.values(state.entities).filter((e) => e.role === "prey");
  preys.forEach((e, i) => {
    const color = PREY_COLORS[i % PREY_COLORS.length]!;
    ctx.fillStyle = e.alive ? color : "#333";
    ctx.beginPath();
    ctx.arc(px(e.position.x), py(e.position.y), 8, 0, Math.PI * 2);
    ctx.fill();
  });

  // Predator
  const pred = Object.values(state.entities).find((e) => e.role === "predator");
  if (pred) {
    ctx.fillStyle = pred.alive ? "#ef476f" : "#333";
    ctx.beginPath();
    ctx.arc(px(pred.position.x), py(pred.position.y), 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // HUD
  const remaining = Math.max(0, Math.ceil((state.roundDurationMs - state.elapsedMs) / 1000));
  const completed = state.objectives.filter((o) => o.completed).length;
  ctx.fillStyle = "#a89fc4";
  ctx.font = "16px monospace";
  ctx.fillText(`ECHO — ${remaining}s`, 14, 28);
  ctx.fillText(`Objectives: ${completed}/${state.objectives.length}`, 14, 52);

  if (state.phase === "ended") {
    ctx.fillStyle = "rgba(10, 14, 26, 0.85)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffd23f";
    ctx.font = "bold 42px system-ui";
    ctx.textAlign = "center";
    const text =
      state.winner === "prey"
        ? "PREYS ESCAPED"
        : state.winner === "predator"
          ? "PREDATOR FEASTS"
          : "DRAW";
    ctx.fillText(text, cx, cy);
    ctx.textAlign = "start";
  }
}

// Developer page: try the controller components on a real phone without starting a game.
// Open http://<your-ip>:5174/demo.html with `npm run dev:host`. Not part of the production build.
import { StrictMode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@byoc/ui/src/brand/tokens.css";
import type { ControllerInputValue, ControllerLayout } from "@byoc/protocol";
import { ControllerShell, ControllerView } from "@byoc/ui";

const ARCADE: ControllerLayout = {
  id: "arcade",
  orientation: "landscape",
  components: [
    { id: "stick", type: "joystick", label: "Move" },
    { id: "a", type: "button", label: "Jump", icon: "A" },
    { id: "b", type: "button", label: "Dash", icon: "B" },
  ],
};

const MENU: ControllerLayout = {
  id: "menu",
  orientation: "portrait",
  components: [
    { id: "title", type: "label", text: "Choose with the pad" },
    { id: "pad", type: "dpad", label: "Move in the menu" },
    { id: "ok", type: "button", label: "Confirm", size: "large" },
    { id: "locked", type: "button", label: "Not your turn", disabled: true },
  ],
};

const PARTY: ControllerLayout = {
  id: "party",
  orientation: "portrait",
  components: [
    { id: "question", type: "label", text: "Who is the best liar?" },
    { id: "vote", type: "choice", label: "Your vote", options: ["Alice", "Bob", "Chloé", "Dan"] },
    { id: "chat", type: "text", label: "Table talk", maxLength: 60, placeholder: "Say something" },
  ],
};

const SKETCH: ControllerLayout = {
  id: "sketch",
  orientation: "portrait",
  components: [
    { id: "word", type: "label", text: "Draw: a lighthouse" },
    { id: "canvas", type: "draw", label: "Your drawing" },
    { id: "done", type: "button", label: "Done", size: "large" },
  ],
};

const TRACKPAD: ControllerLayout = {
  id: "trackpad",
  orientation: "landscape",
  components: [
    { id: "aim", type: "touch", label: "Aim" },
    { id: "fire", type: "button", label: "Fire", icon: "●" },
  ],
};

const LAYOUTS = [ARCADE, MENU, PARTY, SKETCH, TRACKPAD];

interface Entry {
  at: number;
  componentId: string;
  value: ControllerInputValue;
}

function Demo() {
  const [index, setIndex] = useState(0);
  const [log, setLog] = useState<Entry[]>([]);
  const perSecond = useRef<number[]>([]);
  const [rate, setRate] = useState(0);
  const layout = LAYOUTS[index];

  const onInput = (componentId: string, value: ControllerInputValue) => {
    const at = performance.now();
    perSecond.current = [...perSecond.current.filter((t) => at - t < 1000), at];
    setRate(perSecond.current.length);
    setLog((entries) => [{ at, componentId, value }, ...entries].slice(0, 8));
  };

  return (
    <ControllerShell>
      <div className="demo-bar">
        <button type="button" onClick={() => setIndex((i) => (i + 1) % LAYOUTS.length)}>
          Next layout ({layout.id})
        </button>
        <span>{rate} msg/s</span>
      </div>
      <ControllerView layout={layout} onInput={onInput} />
      <ol className="demo-log" role="log" aria-label="Inputs sent">
        {log.map((entry) => (
          <li key={entry.at}>
            {entry.componentId}: {JSON.stringify(entry.value)}
          </li>
        ))}
      </ol>
      <style>{`
        .demo-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 5; display: flex;
          justify-content: space-between; align-items: center; padding: 0.5rem 1rem;
          background: var(--byoc-night-2); font-family: var(--byoc-font-mono); }
        .demo-bar button { min-height: 44px; font: inherit; }
        .demo-log { position: fixed; bottom: 0; left: 0; margin: 0; padding: 0.5rem 1rem 0.5rem 2rem;
          max-height: 30vh; overflow: hidden; font-family: var(--byoc-font-mono); font-size: 0.8rem;
          color: var(--byoc-mist-2); pointer-events: none; }
      `}</style>
    </ControllerShell>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>
);

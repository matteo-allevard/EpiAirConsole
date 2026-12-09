import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@byoc/ui/src/brand/tokens.css";
import { ControllerShell } from "@byoc/ui";
import { App } from "./App";
import { isEmbedded } from "./simulated";
import "./styles/theme.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* No full screen for simulated controllers: they live in an iframe of the console. */}
    <ControllerShell fullscreen={!isEmbedded()}>
      <App />
    </ControllerShell>
  </StrictMode>
);

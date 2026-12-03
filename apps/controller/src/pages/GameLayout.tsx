import type { GameLayout as GameLayoutType } from "@byoc/protocol";
import { sendInput } from "../api/socket";
import { LayoutRenderer } from "../components/LayoutRenderer";

export function GameLayout({ layout }: { layout: GameLayoutType }) {
  return (
    <main
      style={{
        padding: 24,
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <LayoutRenderer layout={layout} onInput={sendInput} />
    </main>
  );
}

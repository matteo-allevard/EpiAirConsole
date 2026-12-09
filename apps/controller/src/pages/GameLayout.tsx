import type { GameLayout as GameLayoutType } from "@byoc/protocol";
import { ControllerView } from "@byoc/ui";
import { sendInput } from "../api/socket";

export function GameLayout({ layout }: { layout: GameLayoutType }) {
  return <ControllerView layout={layout} onInput={sendInput} />;
}

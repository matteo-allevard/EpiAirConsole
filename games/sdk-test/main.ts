// Smallest possible game: shows the players and every event the SDK receives.
import {
  connect,
  type ControllerLayout,
  type Game,
  type Player,
  type PlayerInput,
} from "@byoc/sdk";

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in index.html`);
  return found;
}

const status = element("status");
const count = element("count");
const playerList = element("players");
const eventList = element("events");

function describe(player: Player): string {
  const roles = [player.isHost && "host", !player.connected && "disconnected"].filter(Boolean);
  return `${player.avatar} ${player.pseudo}${roles.length ? ` (${roles.join(", ")})` : ""}`;
}

function showPlayers(game: Game): void {
  count.textContent = String(game.players.length);
  playerList.replaceChildren(
    ...game.players.map((player) => {
      const item = document.createElement("li");
      item.textContent = describe(player);
      if (!player.connected) item.className = "disconnected";
      return item;
    })
  );
}

/** One component of each kind that sends something, to try every input. */
const layout: ControllerLayout = {
  id: "everything",
  components: [
    { id: "title", type: "label", text: "SDK test: every input is shown on the TV" },
    { type: "button", id: "fire", label: "Fire", icon: "●" },
    { type: "button", id: "locked", label: "Locked", disabled: true },
    { type: "dpad", id: "pad", label: "Direction" },
    { type: "joystick", id: "stick", label: "Move" },
    { type: "choice", id: "colour", label: "Colour", options: ["Red", "Green", "Blue"] },
    { type: "text", id: "message", label: "Message", maxLength: 40 },
    { type: "touch", id: "zone", label: "Touch zone" },
    { type: "draw", id: "canvas", label: "Drawing" },
  ],
};

function describeInput(game: Game, { playerId, component, value }: PlayerInput): string {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return `${player?.pseudo ?? playerId} → ${component} ${JSON.stringify(value)}`;
}

function logEvent(text: string): void {
  const item = document.createElement("li");
  item.textContent = `${new Date().toLocaleTimeString()} ${text}`;
  eventList.prepend(item);
}

try {
  const game = await connect();
  status.textContent = "Connected to the console.";
  showPlayers(game);
  if (game.players.length > 0) game.setController("all", layout);

  game.on("playerJoin", (player) => {
    logEvent(`${player.pseudo} joined`);
    showPlayers(game);
    game.setController(player.id, layout);
  });
  game.on("input", (input) => logEvent(describeInput(game, input)));
  game.on("playerLeave", (player) => {
    // Still in the list: the phone lost its connection and may come back. Otherwise the seat is free.
    const kept = game.players.some((other) => other.id === player.id);
    logEvent(`${player.pseudo} ${kept ? "lost the connection" : "left the room"}`);
    showPlayers(game);
  });
  game.on("playerReconnect", (player) => {
    logEvent(`${player.pseudo} is back`);
    showPlayers(game);
  });
} catch (error) {
  status.textContent = error instanceof Error ? error.message : String(error);
}

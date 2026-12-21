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
const everything: ControllerLayout = {
  id: "everything",
  components: [
    { id: "title", type: "label", text: "SDK test: every input is shown on the TV" },
    { type: "button", id: "next", label: "Switch to the race controller", size: "large" },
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

/** A second controller, to try switching during the game (E6-05): one player at a time. */
const race: ControllerLayout = {
  id: "race",
  orientation: "landscape",
  components: [
    { id: "title", type: "label", text: "Race controller" },
    { type: "joystick", id: "stick", label: "Steer" },
    { type: "button", id: "fire", label: "Boost", icon: "B" },
    { type: "button", id: "next", label: "Back to every input" },
  ],
};

/** The controller each player has now. */
const current = new Map<string, ControllerLayout>();

function give(game: Game, playerId: string, layout: ControllerLayout): void {
  current.set(playerId, layout);
  game.setController(playerId, layout);
}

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
  for (const player of game.players) give(game, player.id, everything);

  game.on("playerJoin", (player) => {
    logEvent(`${player.pseudo} joined`);
    showPlayers(game);
    give(game, player.id, everything);
  });
  game.on("input", (input) => {
    logEvent(describeInput(game, input));
    // "fire" makes that phone vibrate, and no other (E7-06).
    if (input.component === "fire" && "pressed" in input.value && input.value.pressed) {
      game.feedback(input.playerId, { vibrate: 60 });
    }
    // "next" switches only this player's phone, without a reload or a reconnection.
    if (input.component === "next" && "pressed" in input.value && !input.value.pressed) {
      const next = current.get(input.playerId) === race ? everything : race;
      give(game, input.playerId, next);
      const player = game.players.find((candidate) => candidate.id === input.playerId);
      logEvent(`${player?.pseudo ?? input.playerId} now has the "${next.id}" controller`);
    }
  });
  game.on("playerLeave", (player) => {
    // Still in the list: the phone lost its connection and may come back. Otherwise the seat is free.
    const kept = game.players.some((other) => other.id === player.id);
    if (!kept) current.delete(player.id);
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

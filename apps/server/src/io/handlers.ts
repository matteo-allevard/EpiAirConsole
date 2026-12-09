import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import { ControllerStore } from "../games/controllers";
import {
  EVENTS,
  checkInput,
  parseLayout,
  type ControllerLayout,
  type ControllerSetPayload,
  type ControllerSetResponse,
  type PlayerJoinPayload,
  type PlayerJoinResponse,
  type ConsoleSubscribeResponse,
  type PlayerInput,
  type PlayerInputPayload,
} from "@byoc/protocol";

interface SocketData {
  role?: "player" | "console";
  code?: string;
  playerId?: string;
}

const consoleRoom = (code: string) => `console:${code}`;
/** Each phone joins its own channel, so that a layout only reaches the players it is for. */
const playerChannel = (code: string, playerId: string) => `player:${code}:${playerId}`;

export function registerHandlers(
  io: Server,
  manager: RoomManager,
  controllers: ControllerStore = new ControllerStore()
): void {
  /** Stores the layout of each player and sends it to their phone only (ADR 0005 §1). */
  function sendLayout(code: string, playerIds: readonly string[], layout: ControllerLayout | null) {
    if (layout) controllers.set(code, playerIds, layout);
    for (const playerId of playerIds) {
      io.to(playerChannel(code, playerId)).emit(EVENTS.CONTROLLER_LAYOUT, layout);
    }
  }

  io.on("connection", (socket: Socket) => {
    const data = socket.data as SocketData;

    socket.on(
      EVENTS.PLAYER_JOIN,
      (payload: PlayerJoinPayload, ack: (r: PlayerJoinResponse) => void) => {
        try {
          const { player, isHost } = manager.addPlayer(
            payload.code,
            payload.pseudo,
            payload.avatar
          );
          data.role = "player";
          data.code = payload.code.toUpperCase();
          data.playerId = player.id;
          socket.join(playerChannel(data.code, player.id));

          const room = manager.get(data.code)!;
          io.to(consoleRoom(data.code)).emit(EVENTS.ROOM_STATE, room);

          // Demo game: a player who joins during the game gets its layout too.
          if (room.game) sendLayout(room.code, [player.id], room.game.layout);

          ack({ ok: true, playerId: player.id, isHost });
        } catch (e) {
          ack({
            ok: false,
            error: e instanceof Error ? e.message : "Unknown error",
          });
        }
      }
    );

    socket.on(
      EVENTS.CONSOLE_SUBSCRIBE,
      ({ code }: { code: string }, ack: (r: ConsoleSubscribeResponse) => void) => {
        const room = manager.get(code);
        if (!room) {
          ack({ ok: false, error: "Room not found" });
          return;
        }
        data.role = "console";
        data.code = room.code;
        socket.join(consoleRoom(room.code));
        ack({ ok: true, room });
      }
    );

    socket.on(
      EVENTS.GAME_START,
      ({
        code,
        name,
        layout,
      }: {
        code: string;
        name: string;
        layout: { components: unknown[] };
      }) => {
        try {
          const parsed = parseLayout(layout);
          if (!parsed.ok) throw new Error(parsed.errors.join("; "));
          const room = manager.startGame(code, name, parsed.layout);
          io.to(consoleRoom(room.code)).emit(EVENTS.ROOM_STATE, room);
          io.to(consoleRoom(room.code)).emit(EVENTS.GAME_STARTED, room.game);
          sendLayout(
            room.code,
            room.players.map((player) => player.id),
            parsed.layout
          );
        } catch {
          // demo only, ignore
        }
      }
    );

    socket.on(EVENTS.GAME_STOP, ({ code }: { code: string }) => {
      try {
        const room = manager.stopGame(code);
        io.to(consoleRoom(room.code)).emit(EVENTS.ROOM_STATE, room);
        io.to(consoleRoom(room.code)).emit(EVENTS.GAME_STOPPED);
        // Every phone goes back to the waiting screen.
        sendLayout(room.code, controllers.clear(room.code), null);
      } catch {
        // ignore
      }
    });

    // The game, through the console, gives a layout to some players.
    socket.on(
      EVENTS.CONTROLLER_SET,
      (payload: ControllerSetPayload, ack?: (response: ControllerSetResponse) => void) => {
        const reply = (response: ControllerSetResponse) => {
          if (typeof ack === "function") ack(response);
        };
        const room = data.role === "console" && data.code ? manager.get(data.code) : undefined;
        if (!room) return reply({ ok: false, error: "Only the console of a room can do this" });

        const { playerIds } = payload ?? {};
        if (!Array.isArray(playerIds) || !playerIds.every((id) => typeof id === "string")) {
          return reply({ ok: false, error: "playerIds must be a list of player ids" });
        }
        const layout = parseLayout(payload.layout);
        if (!layout.ok) {
          return reply({ ok: false, error: `Invalid layout: ${layout.errors.join("; ")}` });
        }
        // Players who left in the meantime are skipped.
        const present = playerIds.filter((id) => room.players.some((player) => player.id === id));
        sendLayout(room.code, present, layout.layout);
        reply({ ok: true, playerIds: present });
      }
    );

    // Each input is checked against the player's current layout before it reaches the game.
    socket.on(EVENTS.PLAYER_INPUT, (payload: PlayerInputPayload) => {
      if (data.role !== "player" || !data.code || !data.playerId) return;
      const { component, value } = payload ?? {};
      const result = checkInput(controllers.get(data.code, data.playerId), component, value);
      if (!result.ok) {
        console.warn(
          `[server] Rejected an input of player ${data.playerId} in room ${data.code}: ${result.error}`
        );
        return;
      }
      const input: PlayerInput = {
        playerId: data.playerId,
        component: component as string,
        value: result.value,
      };
      io.to(consoleRoom(data.code)).emit(EVENTS.PLAYER_INPUT, input);
    });

    socket.on("disconnect", () => {
      const current = socket.data as SocketData;
      if (current.role === "player" && current.code && current.playerId) {
        controllers.remove(current.code, current.playerId);
        const removed = manager.removePlayer(current.code, current.playerId);
        if (removed) {
          const room = manager.get(current.code);
          if (room) {
            io.to(consoleRoom(current.code)).emit(EVENTS.ROOM_STATE, room);
          }
        }
      }
    });
  });
}

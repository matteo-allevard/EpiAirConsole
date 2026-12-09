import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import {
  EVENTS,
  validateControllerInput,
  validateControllerLayout,
  type ConsoleSubscribeResponse,
  type GameLayout,
  type PlayerInputEvent,
  type PlayerInputPayload,
  type PlayerJoinPayload,
  type PlayerJoinResponse,
} from "@byoc/protocol";

interface SocketData {
  role?: "player" | "console";
  code?: string;
  playerId?: string;
}

const consoleRoom = (code: string) => `console:${code}`;
const playersRoom = (code: string) => `players:${code}`;

/**
 * Checks an input against the layout the phone currently shows (ADR 0005, §1): the component
 * must exist, be enabled and visible, and the value must match its type. Returns the event to
 * forward to the console, or null when the input is rejected.
 */
export function acceptInput(
  layout: GameLayout | undefined,
  playerId: string,
  payload: unknown
): PlayerInputEvent | null {
  if (!layout || typeof payload !== "object" || payload === null) return null;
  const { componentId, value, sentAt } = payload as Partial<PlayerInputPayload>;
  const component = layout.components.find((c) => c.id === componentId);
  if (!component || !validateControllerInput(component, value)) return null;
  return {
    playerId,
    componentId: component.id,
    value: value!,
    ...(typeof sentAt === "number" && Number.isFinite(sentAt) ? { sentAt } : {}),
  };
}

export function registerHandlers(io: Server, manager: RoomManager): void {
  io.on("connection", (socket: Socket) => {
    const data = socket.data as SocketData;

    socket.on(
      EVENTS.PLAYER_JOIN,
      (payload: PlayerJoinPayload, ack: (r: PlayerJoinResponse) => void) => {
        // One player per connection: a second join on the same socket (a client that lost track
        // of its state) must not create a duplicate player.
        if (data.role === "player" && data.code && data.playerId) {
          ack({ ok: false, error: "This device has already joined the room" });
          return;
        }
        try {
          const { player, isHost } = manager.addPlayer(
            payload.code,
            payload.pseudo,
            payload.avatar
          );
          data.role = "player";
          data.code = payload.code.toUpperCase();
          data.playerId = player.id;
          socket.join(playersRoom(data.code));

          const room = manager.get(data.code)!;
          io.to(consoleRoom(data.code)).emit(EVENTS.ROOM_STATE, room);

          if (room.game) {
            socket.emit(EVENTS.GAME_STARTED, room.game);
          }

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
      ({ code, name, layout }: { code: string; name: string; layout: unknown }) => {
        const errors = validateControllerLayout(layout);
        if (errors.length > 0) {
          console.warn(`[server] game "${name}" rejected: invalid layout`, errors);
          return;
        }
        try {
          const room = manager.startGame(code, name, layout as GameLayout);
          io.to(consoleRoom(room.code)).emit(EVENTS.ROOM_STATE, room);
          io.to(consoleRoom(room.code)).emit(EVENTS.GAME_STARTED, room.game);
          io.to(playersRoom(room.code)).emit(EVENTS.GAME_STARTED, room.game);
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
        io.to(playersRoom(room.code)).emit(EVENTS.GAME_STOPPED);
      } catch {
        // ignore
      }
    });

    socket.on(EVENTS.PLAYER_INPUT, (payload: unknown) => {
      if (data.role !== "player" || !data.code || !data.playerId) return;
      const event = acceptInput(manager.get(data.code)?.game?.layout, data.playerId, payload);
      if (!event) return; // not in the current layout, disabled, or wrong value: rejected
      io.to(consoleRoom(data.code)).emit(EVENTS.PLAYER_INPUT, event);
    });

    // Developer mode: echo the value so the caller can measure the round trip.
    socket.on(EVENTS.PING, (sentAt: unknown, ack: unknown) => {
      if (typeof ack === "function") ack(sentAt);
    });

    socket.on("disconnect", () => {
      const current = socket.data as SocketData;
      if (current.role === "player" && current.code && current.playerId) {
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

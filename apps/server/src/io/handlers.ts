import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import { ControllerStore } from "../games/controllers";
import { maskBlockedWords } from "../moderation/text-filter";
import {
  EVENTS,
  checkInput,
  parseFeedback,
  parseLayout,
  type ConsoleSubscribeResponse,
  type ControllerFeedbackPayload,
  type ControllerFeedbackResponse,
  type ControllerLayout,
  type ControllerSetPayload,
  type ControllerSetResponse,
  type Room,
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
/** Each phone joins its own channel, so that a layout only reaches the players it is for. */
const playerChannel = (code: string, playerId: string) => `player:${code}:${playerId}`;

export type AcceptedInput = { ok: true; event: PlayerInputEvent } | { ok: false; error: string };

/**
 * Checks an input against the layout the player currently has (ADR 0005, §1): the component
 * must exist, be enabled and visible, and the value must match its type. Returns the event to
 * forward to the console with known fields only, offensive words of a text hidden (E11-04),
 * or the reason of the refusal.
 */
export function acceptInput(
  layout: ControllerLayout | undefined,
  playerId: string,
  payload: unknown
): AcceptedInput {
  if (typeof payload !== "object" || payload === null) {
    return { ok: false, error: "the input must be an object" };
  }
  const { componentId, value, sentAt } = payload as Partial<
    Record<keyof PlayerInputPayload, unknown>
  >;
  const result = checkInput(layout, componentId, value);
  if (!result.ok) return result;
  // The game shows texts on the TV: the filter runs here, never in the game.
  const clean =
    "text" in result.value ? { text: maskBlockedWords(result.value.text) } : result.value;
  return {
    ok: true,
    event: {
      playerId,
      componentId: componentId as string,
      value: clean,
      ...(typeof sentAt === "number" && Number.isFinite(sentAt) ? { sentAt } : {}),
    },
  };
}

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

    /**
     * For the messages a game sends through the console: the room of this console, and the
     * targeted players who are still in it. Returns the reason of the refusal otherwise.
     */
    function consoleTarget(
      playerIds: unknown
    ): { ok: true; room: Room; present: string[] } | { ok: false; error: string } {
      const room = data.role === "console" && data.code ? manager.get(data.code) : undefined;
      if (!room) return { ok: false, error: "Only the console of a room can do this" };
      if (!Array.isArray(playerIds) || !playerIds.every((id) => typeof id === "string")) {
        return { ok: false, error: "playerIds must be a list of player ids" };
      }
      // Players who left in the meantime are skipped.
      const present = playerIds.filter((id) => room.players.some((player) => player.id === id));
      return { ok: true, room, present };
    }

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
      ({ code, name, layout }: { code: string; name: string; layout: unknown }) => {
        const parsed = parseLayout(layout);
        if (!parsed.ok) {
          console.warn(`[server] game "${name}" rejected: invalid layout`, parsed.errors);
          return;
        }
        try {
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
        const target = consoleTarget(payload?.playerIds);
        if (!target.ok) return reply(target);
        const layout = parseLayout(payload.layout);
        if (!layout.ok) {
          return reply({ ok: false, error: `Invalid layout: ${layout.errors.join("; ")}` });
        }
        sendLayout(target.room.code, target.present, layout.layout);
        reply({ ok: true, playerIds: target.present });
      }
    );

    // The game, through the console, makes some phones vibrate: theirs only (E7-06).
    socket.on(
      EVENTS.CONTROLLER_FEEDBACK,
      (
        payload: ControllerFeedbackPayload,
        ack?: (response: ControllerFeedbackResponse) => void
      ) => {
        const reply = (response: ControllerFeedbackResponse) => {
          if (typeof ack === "function") ack(response);
        };
        const target = consoleTarget(payload?.playerIds);
        if (!target.ok) return reply(target);
        const feedback = parseFeedback(payload.feedback);
        if (!feedback.ok) return reply({ ok: false, error: `Invalid feedback: ${feedback.error}` });
        for (const playerId of target.present) {
          io.to(playerChannel(target.room.code, playerId)).emit(
            EVENTS.CONTROLLER_FEEDBACK,
            feedback.feedback
          );
        }
        reply({ ok: true, playerIds: target.present });
      }
    );

    // Each input is checked against the player's current layout before it reaches the game.
    socket.on(EVENTS.PLAYER_INPUT, (payload: unknown) => {
      if (data.role !== "player" || !data.code || !data.playerId) return;
      const result = acceptInput(controllers.get(data.code, data.playerId), data.playerId, payload);
      if (!result.ok) {
        console.warn(
          `[server] Rejected an input of player ${data.playerId} in room ${data.code}: ${result.error}`
        );
        return;
      }
      io.to(consoleRoom(data.code)).emit(EVENTS.PLAYER_INPUT, result.event);
    });

    // Developer mode: echo the value so the caller can measure the round trip.
    socket.on(EVENTS.PING, (sentAt: unknown, ack: unknown) => {
      if (typeof ack === "function") ack(sentAt);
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

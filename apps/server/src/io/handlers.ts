import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import { ControllerStore } from "../games/controllers";
import { maskBlockedWords } from "../moderation/text-filter";
import {
  EVENTS,
  checkInput,
  parseFeedbackSpec,
  parseLayout,
  type ConsoleSubscribeResponse,
  type ControllerLayout,
  type ControllerSetPayload,
  type ControllerSetResponse,
  type FeedbackSetPayload,
  type FeedbackSetResponse,
  type GameEndPayload,
  type GameResults,
  type GameStatusPayload,
  type GameStopPayload,
  type PlayerGameOver,
  type PlayerInputEvent,
  type PlayerInputPayload,
  type PlayerJoinPayload,
  type PlayerJoinResponse,
  type PlayerStatus,
  type Room,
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

/** What one phone shows when a game stops: the reason, and this player's place and score. */
export function gameOverFor(
  playerId: string,
  reason: PlayerGameOver["reason"],
  results?: Pick<GameResults, "ranking" | "scores">
): PlayerGameOver {
  const index = results ? results.ranking.indexOf(playerId) : -1;
  const score = results?.scores[playerId];
  return {
    reason,
    rank: index === -1 ? null : index + 1,
    ranked: results?.ranking.length ?? 0,
    score: typeof score === "number" ? score : null,
  };
}

/**
 * Keeps only what the server can trust in the results a game sent: players of the room, each
 * ranked once, and finite scores (E4-04).
 */
export function cleanResults(room: Pick<Room, "players">, results: unknown): GameResults | null {
  if (typeof results !== "object" || results === null) return null;
  const { gameId, ranking, scores } = results as Partial<Record<keyof GameResults, unknown>>;
  if (typeof gameId !== "string" || gameId === "" || !Array.isArray(ranking)) return null;
  const ids = new Set(room.players.map((player) => player.id));
  const cleanRanking = [
    ...new Set(ranking.filter((id): id is string => typeof id === "string" && ids.has(id))),
  ];
  const cleanScores: GameResults["scores"] = {};
  if (typeof scores === "object" && scores !== null) {
    for (const [id, score] of Object.entries(scores)) {
      if (ids.has(id) && typeof score === "number" && Number.isFinite(score)) {
        cleanScores[id] = score;
      }
    }
  }
  return { gameId, ranking: cleanRanking, scores: cleanScores };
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

  /** Sends each player of the room the pause and whether it is their turn. */
  function sendStatus(room: Room, playerIds: readonly string[] = room.players.map((p) => p.id)) {
    if (!room.game) return;
    for (const playerId of playerIds) {
      const status: PlayerStatus = {
        paused: room.game.paused,
        yourTurn: room.game.turn.includes(playerId),
      };
      io.to(playerChannel(room.code, playerId)).emit(EVENTS.PLAYER_STATUS, status);
    }
  }

  /**
   * Stops the room's game: the console learns it, every phone goes back to the waiting screen and
   * learns why, with its own result. The players stay in the room (E4-04, E4-05).
   */
  function endGame(code: string, reason: PlayerGameOver["reason"], results?: GameResults) {
    const room = manager.stopGame(code);
    io.to(consoleRoom(room.code)).emit(EVENTS.ROOM_STATE, room);
    io.to(consoleRoom(room.code)).emit(EVENTS.GAME_STOPPED);
    sendLayout(room.code, controllers.clear(room.code), null);
    for (const player of room.players) {
      io.to(playerChannel(room.code, player.id)).emit(
        EVENTS.PLAYER_GAME_OVER,
        gameOverFor(player.id, reason, results)
      );
    }
  }

  io.on("connection", (socket: Socket) => {
    /** The room of this socket if it is its console, else undefined. */
    const consoleOf = () =>
      data.role === "console" && data.code ? manager.get(data.code) : undefined;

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
          socket.join(playerChannel(data.code, player.id));

          const room = manager.get(data.code)!;
          io.to(consoleRoom(data.code)).emit(EVENTS.ROOM_STATE, room);

          // A player who joins during a game gets its first layout, the pause and the turn.
          if (room.game) {
            sendLayout(room.code, [player.id], room.game.layout);
            sendStatus(room, [player.id]);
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

    socket.on(EVENTS.GAME_STOP, ({ code, reason }: GameStopPayload) => {
      try {
        endGame(code, reason === "crashed" ? "crashed" : "stopped");
      } catch {
        // ignore
      }
    });

    // The game, through the console, paused, resumed or changed the turn.
    socket.on(EVENTS.GAME_STATUS, (payload: GameStatusPayload) => {
      const room = consoleOf();
      if (!room?.game) return;
      const { paused, turn } = payload ?? {};
      if (typeof paused !== "boolean" || !Array.isArray(turn)) return;
      const ids = turn.filter((id): id is string => typeof id === "string");
      sendStatus(manager.setGameStatus(room.code, { paused, turn: ids }));
    });

    // The game is over: the phones learn their result, the room stays for the next game.
    socket.on(EVENTS.GAME_END, (payload: GameEndPayload) => {
      const room = consoleOf();
      if (!room?.game) return;
      const results = cleanResults(room, payload?.results);
      if (!results) return;
      endGame(room.code, "ended", results);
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

    // The game, through the console, asks the phones of some players to play a sound / vibrate.
    // Like a layout, it goes to those phones only, never to the room (E7-06).
    socket.on(
      EVENTS.FEEDBACK_SET,
      (payload: FeedbackSetPayload, ack?: (response: FeedbackSetResponse) => void) => {
        const reply = (response: FeedbackSetResponse) => {
          if (typeof ack === "function") ack(response);
        };
        const room = data.role === "console" && data.code ? manager.get(data.code) : undefined;
        if (!room) return reply({ ok: false, error: "Only the console of a room can do this" });

        const { playerIds, feedback } = payload ?? {};
        if (!Array.isArray(playerIds) || !playerIds.every((id) => typeof id === "string")) {
          return reply({ ok: false, error: "playerIds must be a list of player ids" });
        }
        // Checked again here: the console is a browser page, so the server trusts nothing it sends.
        const parsed = parseFeedbackSpec(feedback);
        if (typeof parsed === "string") {
          return reply({ ok: false, error: `Invalid feedback: ${parsed}` });
        }
        const present = playerIds.filter((id) => room.players.some((player) => player.id === id));
        for (const id of present) {
          io.to(playerChannel(room.code, id)).emit(EVENTS.PLAYER_FEEDBACK, parsed);
        }
        reply({ ok: true, playerIds: present });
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

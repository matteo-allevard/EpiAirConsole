import type { ControllerLayout } from "@byoc/protocol";

/**
 * The layout each player's phone currently shows, per room (ADR 0005 §1). The server checks each
 * input against it. The server keeps no other game state.
 */
export class ControllerStore {
  /** Room code → player id → layout. */
  readonly #layouts = new Map<string, Map<string, ControllerLayout>>();

  set(code: string, playerIds: readonly string[], layout: ControllerLayout): void {
    let room = this.#layouts.get(code);
    if (!room) {
      room = new Map();
      this.#layouts.set(code, room);
    }
    for (const playerId of playerIds) room.set(playerId, layout);
  }

  get(code: string, playerId: string): ControllerLayout | undefined {
    return this.#layouts.get(code)?.get(playerId);
  }

  remove(code: string, playerId: string): void {
    const room = this.#layouts.get(code);
    room?.delete(playerId);
    if (room?.size === 0) this.#layouts.delete(code);
  }

  /** Forgets every layout of the room. Returns the players who had one. */
  clear(code: string): string[] {
    const playerIds = [...(this.#layouts.get(code)?.keys() ?? [])];
    this.#layouts.delete(code);
    return playerIds;
  }
}

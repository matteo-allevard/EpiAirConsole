import { useEffect, useState } from "react";
import type { CreateRoomResponse, Room } from "@byoc/protocol";
import { createRoom } from "./rooms";
import { onRoomState, subscribeToRoom } from "./socket";

const ROOM_STORAGE_KEY = "byoc:console:room";

function readStoredRoom(): CreateRoomResponse | null {
  try {
    const raw = sessionStorage.getItem(ROOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CreateRoomResponse>;
    if (typeof parsed?.code === "string" && typeof parsed?.joinPath === "string") {
      return { code: parsed.code, joinPath: parsed.joinPath };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredRoom(room: CreateRoomResponse): void {
  try {
    sessionStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(room));
  } catch {
    /* quota or private mode — non-critical */
  }
}

function clearStoredRoom(): void {
  try {
    sessionStorage.removeItem(ROOM_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export interface ConsoleRoom {
  /** The room this console created, kept across pages and reloads of the tab. */
  created: CreateRoomResponse | null;
  /** Its live state from the server, or null until the console has subscribed. */
  room: Room | null;
  loading: boolean;
  error: string | null;
  create: () => Promise<void>;
}

/** The console's room: created once, then followed live on every page (lobby, catalog, game). */
export function useConsoleRoom(): ConsoleRoom {
  const [created, setCreated] = useState<CreateRoomResponse | null>(readStoredRoom);
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!created) return;
    subscribeToRoom(created.code)
      .then(setRoom)
      .catch((e) => {
        clearStoredRoom();
        setCreated(null);
        setRoom(null);
        setError(e instanceof Error ? e.message : "Room unavailable");
      });
    return onRoomState(setRoom);
  }, [created]);

  async function create() {
    setLoading(true);
    setError(null);
    try {
      const response = await createRoom();
      writeStoredRoom(response);
      setCreated(response);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  return { created, room, loading, error, create };
}
